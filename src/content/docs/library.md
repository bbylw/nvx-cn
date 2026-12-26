---
title: 库指南
description: 用 nvx 库完成冷启动、快照恢复与重启后的重新附着，并理解调用方拥有什么。
group: use
order: 6
---

`nvx` 是运行 NVX 微虚拟机的 Rust 库。它提供机制与值类型：VM 配置、在调用方拥有的目录中启动、一种快照格式、由调用方驱动的恢复、到运行中 VM 的经过认证的连接，以及客户机侧对捕获与恢复的配合。

库不保存状态，不运行工作负载，也不构建客户机空间。部署需要的其余部分由程序自己拥有。NVX 自己的 `nvx` CLI 就是这样的程序，它把沙箱与快照保存在自己的 store 中。

本页跟随一个宿主程序的三个工作流：冷启动、从快照恢复，以及程序重启后的重新附着。

## 启动值

一次启动需要两个值：

- `host::runtime::Runtime`：OpenVMM、客户机内核与 initramfs 的路径，它们的 `RuntimeIdentity`，hypervisor，以及启动选项。
- `host::config::VmConfig`：处理器与内存、root（blockless 或带 upper 的镜像）、工作负载看到的 view、网络、导出的宿主路径、启动控制台，以及只有冷启动才需要的 `Boot`。

`VmConfig::check` 在不读取宿主的情况下检查配置；`host::vm::create` 在启动任何东西之前检查整个启动。

## 冷启动

1. 用 `vm::create_private_dir` 创建仅当前用户可访问的 VM 目录，并用 `VmDir::open` 打开它。每台 VM 一个目录。
2. 对带有 `Boot` 的配置调用 `vm::create(&runtime, &config, None, &dir)`。它检查启动、创建 VM 日志并返回 `Prepared`，此时还没有启动任何东西。需要恢复中断启动的程序现在记录 `capability()` 与 `outputs()`。
3. `vm::spawn(prepared)` 以分离方式启动 OpenVMM，返回 `Launched`：经过验证的 `Process`、`VmOutputs` 与 `Capability`。`Capability` 通过 OpenVMM 的标准输入传递，库从不把它写入文件。自带启动器的程序改用 `Prepared::into_command`。
4. 程序通过 `Launched::connect` 打开 `Connection`，与客户机说自己的协议。连接前会检查 VM 进程确实在服务端点，并用 capability 认证。启用 `agent` feature 时，如果客户机是分层 root 的 nvx-init，可以把连接交给 `agent::Agent`。
5. `vm::stop` 通过回调请求客户机结束 VM，或在宽限期后终止进程；它读取 OpenVMM 的 outcome report，并保留真实退出状态。

```rust
use nvx::host::{config::VmConfig, runtime::Runtime, vm};

let dir = vm::create_private_dir(path)?;
let dir = vm::VmDir::open(&dir)?;
let prepared = vm::create(&runtime, &config, None, &dir)?;
let launched = vm::spawn(prepared)?;

// 程序自己的协议，或 agent::Agent
let connection = launched.connect(deadline)?;
```

需要分层 root、并由 nvx-init 监管时，程序不需要自己实现协议。`agent::compatibility` 给出运行时身份中要声明的契约，`agent::boot_command_line` 渲染交给 nvx-init 的启动 token；`Agent` 可以 ping 客户机、映射宿主路径、运行工作负载、流式转发输出，并通过 `vm::stop` 的回调停止 VM。

## 从快照恢复

快照目录严格包含 `key.bin`、`snapshot.json` 与 `openvmm/`；`openvmm/` 里是 OpenVMM 的 manifest、内存与保存的状态。

捕获时，VM 从带 `CaptureConfig` 的 `VmConfig` 冷启动，使用 blockless root 且没有 export。程序通过自己的协议请求客户机快照；客户机用 `guest::snapshot::capture` 捕获，随后 VM 退出。拿到 `Process::wait` 的退出证明后，`snapshot::finish_capture` 检查捕获，并在 `openvmm/` 旁边写入 key 与描述；程序把这三项移入自己的新空目录。

恢复：

1. 取得程序自己的快照锁，用 `Snapshot::open` 打开并检查严格格式。
2. 对不带 `Boot` 的配置调用 `vm::create(&runtime, &config, Some(&snapshot), &dir)`。创建会根据当前时间用 `Snapshot::accepts` 检查快照，把快照的 OpenVMM 文件硬链接到 VM 目录的 `openvmm/`，并绑定 restore-ready 监听器。
3. 用 `Prepared::guest_restore_record` 与一个 16 字节 `TransactionId` 构建 `GuestRestoreRecord`，通过 `Prepared::supply_activation_record` 交给客户机；OpenVMM 会在第一个恢复的处理器运行前把它封进 restore packet。然后用 `vm::spawn` 启动。
4. 用 `host::restore::RestoreMachine` 驱动恢复：接收 restore-ready 事件、连接并认证、请求客户机 Ready，直到状态为 `Done` 或失败。客户机侧由 `guest::restore::GuestRestore` 读取记录、应用空间并报告 Ready。
5. 恢复完成后发送映射表与工作负载；失败则停止 VM。

恢复的配置可以把 `ConsoleAttachment::Listener` 接到启动控制台，即使捕获时控制台没有连接。这样程序可以读到恢复后客户机写到控制台的内容，例如 panic 或 OOM kill。捕获时未连接的控制台会丢弃没有客户端时的输出。

## 重启后重新附着

丢弃 `Launched` 只关闭 VM 进程的句柄，不会结束 VM；VM 会继续运行。程序重启后，需要在自己的持久、私有存储中保存 `vm::SavedVm`：VM 目录、控制端点、capability 字节、进程 `ProcessRef`、运行时身份，以及读取 stop 所需的 `VmOutputs`。

- `vm::attach(&saved, &runtime, deadline)` 检查运行时身份、持有进程引用、确认端点由该进程服务，并用保存的 capability 认证。返回的 `Attached` 包含进程与 `Connection`。
- `vm::verify(&saved, &identity)` 做同样的运行时与进程检查，但不连接，返回持有的 `Process`，可以等待或停止。
- 运行时身份不匹配时返回 `ErrorKind::RuntimeMismatch`；程序不能驱动该 VM，但可以通过 `Process::open` 停止它。

失败不会向 VM 发信号，也不会修改保存的值；程序可以保留它们并稍后重试。

## 调用方拥有什么

早期版本在 `nvx` 中保存沙箱与模板 store、租约、锁、阻塞式 clone 驱动与路径规则。现在这些都不在库里。

**路径与镜像检查。** 程序定位 OpenVMM、内核与 initramfs，并用安装元数据记录的身份标记它们，例如发布包的 `SHA256SUMS` 中的 SHA-256。程序在 `CompatibilityIdentity` 中声明它与客户机说的契约，并在无法继续驱动旧 VM 或恢复旧快照时更新它。镜像由 OpenVMM 在启动时打开；库只检查路径，恢复时检查元数据。程序要保证路径一直指向它检查过的对象，例如把镜像放在其他账户无法写入的位置。

**导出。** `ExportPlan` 只保存路径；库检查并下沉它们，但不读取宿主。OpenVMM 启动时才解析路径。程序要在竞态中、重启后以及工作负载可写的区域里维持这些路径的含义。

**持久状态。** 库不记录 VM、启动、捕获或快照。程序自己持久化恢复所需的值：启动前保存 capability 与 outputs，启动后保存 `SavedVm`，重启后完成捕获所需的 `CaptureContext`，以及自己命名和保存的快照。capability 是秘密，库从不把它写入文件。

## 示例

代码库中的 examples 只通过公开 API 编译：

- `host-workflows`：冷启动、stop、捕获、恢复与 attach。
- `external-launch`：端到端冷启动，使用调用方自己的启动器。
- `agent-workload`：通过 nvx-init 启动 Ubuntu 层，运行工作负载并取回两个输出流与退出状态。
- `guest-workflows`：客户机侧的捕获与恢复步骤。

这些示例是理解 API 边界的最短路径；具体的类型与错误契约以 rustdoc 为准。
