---
title: 架构设计
description: NVX 微虚拟机与单工作负载客户机运行时的架构、信任边界与生命周期。
group: dev
order: 1
---

NVX 为 Linux 或 Windows 宿主提供一个小的、带版本的虚拟机，用来运行 Linux 工作负载。客户机看到的机器由 **NVX machine profile** 定义，而不是从选中的 hypervisor 反推。KVM、MSHV 与 WHP 只提供执行服务；machine profile 给出统一的启动、CPU、内存、设备、时间与生命周期契约。

<div class="design-map" aria-label="NVX 架构层次">
  <div class="design-map-node design-map-node--accent">
    <span>01</span>
    <strong>宿主编排</strong>
    <small>配置、策略、挂载</small>
  </div>
  <div class="design-map-node">
    <span>02</span>
    <strong>OpenVMM · NVX machine profile</strong>
    <small>机器、设备、生命周期</small>
  </div>
  <div class="design-map-node">
    <span>03</span>
    <strong>执行后端</strong>
    <small>KVM / MSHV / WHP</small>
  </div>
  <div class="design-map-node design-map-node--ink">
    <span>04</span>
    <strong>客户机内核与代理</strong>
    <small>启动、修复、监管</small>
  </div>
  <div class="design-map-node design-map-node--accent">
    <span>05</span>
    <strong>单一工作负载</strong>
    <small>VM 就是隔离边界</small>
  </div>
  <div class="design-map-node">
    <span>06</span>
    <strong>快照与外部挂载</strong>
    <small>不可变产物</small>
  </div>
</div>

实现状态、当前限制、验证过程、测试覆盖与交付计划不属于这套架构手册，它们分别在[持续集成](/docs/ci/)、[用例矩阵](/docs/case-matrix/)与[打包与交付](/docs/distribution/)中。

## 第 1 章 · 架构总览

NVX 的目标不是成为通用虚拟机管理器，而是把“一台微虚拟机”收敛成“一个隔离的工作负载”：短启动路径、小状态面、固定的客户机可见契约，以及可在 KVM、MSHV 与 WHP 之间保持一致的机器模型。

### 目标

- **硬件强制隔离。** 工作负载与宿主之间至少有一层由 hypervisor 执行的 VM 边界，而不是共享内核的命名空间。
- **单一工作负载。** 一台 VM 为一个工作负载服务；客户机 init 不引入 pod 基础设施、pause 容器或任意额外容器服务。
- **固定机器。** 设备身份、地址、中断与发现方式固定，后端差异不泄漏到客户机。
- **可检查的契约。** 启动 token、控制会话、快照格式与时间 ABI 都有明确版本，并有独立的一致性向量。
- **可恢复。** 快照是不可变产物；恢复重建进程本地资源，客户机完成修复并报告 Ready。

### 非目标

NVX 不提供通用外设模型、完整 PC 兼容性、嵌套虚拟化、动态设备热插拔、通用容器编排、完整 systemd 虚拟机，或跨版本状态迁移。客户机用户态是 Alpine、Ubuntu 或 Azure Linux 的 Linux 用户态，不是它们的原生内核或 systemd 虚拟机。

### 信任边界

| 主体 | 信任位置 | 关键约束 |
| --- | --- | --- |
| 宿主编排器 | 受信 | 拥有配置、策略、挂载与持久状态；决定何时启动、捕获或恢复。 |
| OpenVMM / machine profile | 受信 | 实现机器与设备；验证启动输入；不信任客户机写入。 |
| 客户机内核与 init | 受信，但边界内 | 组装 root、运行工作负载、执行时间 ABI；不能越过 VM 边界。 |
| 工作负载 | 不受信 | 以固定非 root 身份运行，默认无入站网络，只能使用显式授予的资源。 |
| 快照与外部挂载 | 数据 | 快照不可变；外部挂载由调用方检查并在启动时解析。 |

VM 边界是主要隔离边界。客户机内的命名空间、cgroup 与凭据是纵深防御，不替代硬件虚拟化。

### 兼容性与版本

客户机可见契约独立版本化：启动 token、控制会话、控制协议、时间 ABI、快照格式与恢复 packet。快照 key 记录捕获它的运行时身份与契约版本；恢复时若任一不同，恢复被拒绝，必须重新捕获。CLI 的 state/store 格式也不承诺跨版本迁移。

## 第 2 章 · 虚拟机架构

machine profile 是一个允许列表：它直接构造所需的机器，而不是创建一台标准 PC 再删除设备。这样客户机看到的平台在所有后端上一致。

### 机器模型

机器身份、内存大小、CPU 数量与设备拓扑在启动时固定。客户机可见设置由 machine profile 拥有，不从 hypervisor 能力推断。启动输入包括内核、initramfs、固定设备树与 NVX 自己的启动 token。

### CPU 与拓扑

支持 1、2、4 或 8 个 vCPU。微虚拟机保留一个共享中断状态页，并使用共享状态边沿触发的 virtio 中断。CPU 配置档由 OpenVMM 选择；内置配置档覆盖限定的 Intel 与 AMD 代次，其他 CPU 使用宿主派生的开发配置档，并在启动时明确告警。

### 内存

RAM 大小由调用方指定，Alpine 默认 128 MiB，Ubuntu 与 Azure Linux 默认 512 MiB。设备 MMIO 区域与保留区域固定在机器配置中。捕获时可以预留高于启动值的内存容量，但启动内存与容量都必须是 128 MiB 的倍数。

### 中断与 I/O

设备使用固定的 virtio-mmio 地址与中断输入。控制台、块设备、网络与 virtio-fs 共享同一套传输与发现规则。平台控制设备提供字节通道、关机与快照请求；客户机通过这些固定接口与宿主交互，不依赖 ACPI 或 PCI 枚举。

### 设备拓扑

每类设备有固定身份、地址、中断与有界状态。设备在捕获与恢复期间的行为是架构的一部分：哪些状态被保存、哪些连接在恢复后重建、哪些输出可以丢弃，都在设备章节中定义。

## 第 3 章 · 虚拟设备

虚拟设备暴露少量稳定的客户机接口。接口的身份与位置固定，状态有界，捕获与恢复行为明确。

### 平台控制设备

提供字节通道、关机与快照请求。客户机通过控制端口 `0x604` 以 8 位状态停止 VM；快照请求由客户机代理接收并转为捕获流程。

### 时钟与时间

时间 ABI v1 使用 Hyper-V reference TSC page 作为客户机时钟。客户机在启动时检查该页；缺少它就以状态 193 关机。恢复时客户机把停机时间计入启动时间与墙钟，单调时间从捕获点继续。OpenVMM 拒绝在命令行中覆盖时钟参数，例如 `tsc_early_khz` 或 `lapic_timer_hz`。

### 控制台

启动通信与运行时控制分开。启动控制台是 `hvc1`，承载内核早期消息与交互式 shell；字节通道 `hvc0` 承载控制会话。控制会话是经过认证的有序字节流，应用协议在其上分帧。

### 块存储

存储角色固定：只读发行版层、可写 scratch 或 RAM upper，以及恢复所需的元数据。设备不提供任意热插拔；镜像在启动时按路径打开，调用方负责在打开前验证镜像。

### 网络

网络身份、地址、策略与入站访问在启动时确定。可移植网络配置要求显式 `--network-profile portable`，并在 KVM、MSHV 与 WHP 上使用同一进程内数据平面。默认入站拒绝，出站可按 CIDR、协议与端口收窄；代理模式把出站收敛到单一 HTTP/HTTPS 代理。

### 宿主文件系统

virtio-fs 聚合设备把宿主目录或单个文件映射到客户机目标。目标路径有保留列表，访问策略可以隐藏、重新暴露或收窄可写范围。宿主路径在启动时解析；调用方要保证路径在启动前不被替换。

## 第 4 章 · 客户机运行时

客户机运行时把一台微虚拟机变成一个有单一工作负载的沙箱。隔离与资源边界是 VM 本身；客户机 init（PID 1）在 VM 的 root 中以普通进程运行工作负载。

### 分层 root

分层沙箱由只读 `distro` 镜像与可写 upper 组成。`distro` 可以是 EROFS 文件系统或带指定 GUID 的 GPT 磁盘；upper 是独立的 ext4 scratch 或 tmpfs。`nvx-init` 组装 root、设置 VM 级主机名，并切换到该 root。blockless managed root 则由 managed agent 在 initramfs root 中直接运行工作负载。

### 工作负载模型

工作负载以固定非 root 身份运行，默认 `65534:65534`，没有补充组、没有 capabilities，并设置 `no_new_privs`。每次执行拥有自己的进程组；正常结束时整个进程组被清理。请求内存或任务限制时，执行进入一个受限 cgroup，结束后 cgroup 被杀死并删除。

### 隔离与资源

默认执行共享 VM 的 mount、PID、UTS 与网络命名空间。`--isolate` 可以为一个执行创建新的 PID、UTS、mount 命名空间与私有 `/proc`；它仍使用 VM root、映射与初始主机名。命名空间不可用时工作负载不会启动。

### 宿主与客户机控制

宿主通过经过认证的控制会话发送映射表、启动执行、转发标准输入输出并请求停止。客户机代理在每个控制请求上校验类型、身份与顺序；控制会话的流控窗口有界。应用消息可以跨多个 DATA 记录，由应用自己的分帧重组。

## 第 5 章 · VM 生命周期与状态

VM 生命周期是一个有明确所有权与提交边界的状态机。冷启动创建新的机器 generation；快照在发布不可变状态后终止 generation；恢复从该状态创建新的进程 generation，并重建进程本地资源。

| 状态 | 含义 | 允许的下一步 |
| --- | --- | --- |
| `Constructing` | 校验配置、创建 VM 目录、准备设备 | 启动或恢复成功进入 `Running`；失败进入 `Failed` |
| `Running` | 客户机执行中，控制会话可用 | 客户机请求捕获进入 `Capturing`；退出或宿主停止进入 `Stopping` |
| `Capturing` | 客户机静默、收集状态、准备发布 | 边界前拒绝回到 `Running`；提交后进入 `Published` |
| `Published` | 快照不可变，源 generation 可终止 | clone 或 resume 进入 `Constructing` |
| `Stopping` | 有序退出与拆解 | 终止 |
| `Failed` | 校验、重建或设备启动失败 | 终止 |

### 启动协议

启动输入是内核、initramfs、机器配置与 NVX 启动 token。Linux direct loader 使用 Intel MP table，不依赖 ACPI。客户机 `/init` 以 PID 1 运行：禁用模块加载、执行时间 ABI 启动步骤，然后进入交互 shell、一次性工作负载或受管代理。

### 就绪与运行时控制

Ready 是宿主可以发送工作负载的前提。客户机在完成 root 组装、网络配置与时间修复后报告 Ready；宿主在收到 Ready 之前不会发送映射表或启动执行。控制操作在认证会话上按顺序执行，每个请求都有超时。

### 快照协议

捕获由客户机发起：客户机静默执行、收集设备与内存状态、准备发布。只有在边界明确且 VMM 成功退出后，捕获才写入 key、描述与 OpenVMM 状态目录。超时或边界不确定时不会发布快照。

### 快照产物与挂载

快照目录严格包含 `key.bin`、`snapshot.json` 与 `openvmm/`。key 记录运行时身份与契约版本；snapshot.json 描述机器与恢复所需元数据；openvmm/ 保存 manifest、内存与设备状态。快照不可变，恢复通过硬链接把所需文件映射进沙箱视图。

### 恢复协议

恢复先做准入检查：运行时身份、后端、镜像容量、scratch 长度与内存范围。然后重建 VM、把 restore packet 交给客户机、等待 restore-ready 事件、完成认证并请求 Ready。客户机应用 root 与网络、重播熵、修复时间，并在 Ready 后接收工作负载。失败会以明确的阶段与类别报告，不把不确定状态当成成功。

### 关机与失败

客户机可以请求有序关机，宿主也可以停止 VM。宿主先请求客户机结束，宽限期后终止进程，并读取 OpenVMM 的 outcome report。失败按阶段分类：请求、宿主、快照、客户机修复或无法归因；错误信息保留可检查的证据。

## 继续阅读

- [库指南](/docs/library/)：调用方如何驱动冷启动、恢复与重新附着。
- [客户机代理规范](/docs/guest-agent/)：init 在客户机空间里拥有什么。
- [项目结构](/docs/project-structure/)：这些契约在源码中的位置。
- [用例矩阵](/docs/case-matrix/)：场景与测试的对应关系。
