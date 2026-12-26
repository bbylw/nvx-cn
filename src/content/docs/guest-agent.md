---
title: 客户机代理规范
description: NVX 客户机 init 的职责：构建空间、运行执行、协调捕获并在 Ready 前完成恢复。
group: guest
order: 3
---

`nvx` 解析契约、捕获客户机并驱动恢复，但它不构建客户机空间，也不运行执行。每个 init agent 两者都做；`nvx` 不强制下面的义务。唯一的例外是时间守护进程，由 `TimeAbi::start_daemon` fork。

这些规范给出 init agent 的契约：它如何构建客户机空间、运行执行、与宿主协调捕获，并在 Ready 前完成恢复。`nvx-init` 是分层 root 的 PID 1，也是贯穿全文的示例。

## 所有权

init 在冷启动时读取公开启动契约，或在恢复时读取 guest-restore record，并从它们构建 VM 的唯一空间。它拥有：

- root，包括运行时挂载与 view binds；
- 映射源/目标 root 的 mapper 与描述符；
- 自己的 helper；
- 控制会话；
- 每一次执行。

每个所有者都要在它所拥有的东西使用期间保持存活。传输重置不意味着新的 root，也不意味着新的 guest restore。

库的调用把这些全部留给 init：

- `guest::snapshot::capture` 不停止执行、不驱动传输、不关闭 VM；它只返回捕获如何结束，或带处置信息的失败。
- `guest::restore::GuestRestore` 不持有工作区或准入 fence，不做系统调用，也不启动进程；init 把会话收到的内容喂给它，并执行它返回的动作。
- `TimeAbi::start_daemon` fork 时间守护进程，由 init 作为 helper 监管。nvx-init 的早期启动以 `nvx-time boot` 启动它；网络发布监听端口时再启动 announcer，然后替换为 nvx-init，由后者继承这两个子进程。

没有其他调用会启动进程。捕获的修复通过时间 ABI 的私有 `TimeAbi::restore_finish` 完成；在没有时间守护进程的 report-only 模式下，它在调用进程中自行运行。announcer 是程序 `/sbin/nvx-ingress`，由 init 自己运行，或让 `nvx-ingress start` 从它绑定的 socket 运行。

## 兼容性

每个客户机机制只解释自己的格式，遇到无法解释的格式就拒绝：

- `guest_restore::GuestRestoreRecord` 解码版本 2 的客户机恢复记录。
- `TimeAbi` 检查 OpenVMM 时间 ABI 版本 1 的 reference-time 模式，解码版本 1 的恢复 packet 与时间样本；修复需要 NVX 内核，因为它的停机注入会把恢复停机时间加到启动时间与墙钟上。
- `protocol` 的解析器读取内核命令行 token 与 rustdoc 中记录的 payload。

调用某个机制的 init 只依赖该机制文档化的 ABI，不依赖 nvx-init 的约定。启动 token、root 与宿主协议属于 init 自己；宿主在运行时身份的 compatibility identity 中命名它们，`nvx` 只比较、不解释。

## 构建空间

NVX 的参考空间是 nvx-init 实现的内部代码，不是公开 API：`guest::root`、`guest::view`、`guest::gpt`、`guest::mappings` 的 mapper、`guest::restore::apply` 及其类型都是 crate 私有的。另一个 init 可以构建自己的空间，或改写这些代码。

空间的输入是公开契约：

- 冷启动时，nvx-init 从内核命令行读取 root token（`protocol::root::RootLayout`）、view token（`protocol::view`）、宿主 export（`protocol::export::HostExport`）或 CLI 的 live shares（`protocol::share` 限制目标）、DNS 服务器（`protocol::cmdline::dns_server`），以及宿主映射表的数量（`MappingTable::announced`）。
- 恢复后，`GuestRestoreRecord` 持有启动设置；快照捕获的配置持有固定输入：运行时目录、块设备、host filesystem 设备的 tag、NIC 网关与设备等待时间。不要用捕获的启动 view 或网络替代恢复自己的记录。
- 宿主映射表在 init 就绪后以 `MAPS` 分段到达，由 `protocol::maps` 解码。

参考空间的规则：

- **Root。** `distro` 设备上的镜像（EROFS 或 GPT）在 overlay 下与 upper 组合，以 `nosuid,nodev` 挂载在运行时目录 `/run/nvx` 下。upper 是 ext4 scratch，或 tmpfs；后者默认上限为内存的一半，契约可指定 1–90%。恢复的 upper 必须是空的。
- **运行时文件系统。** root 的每个挂载都是 `nosuid,nodev`；然后挂载 `/proc`、只读 `/sys`、只包含 null/zero/full/random/urandom/tty 的 `/dev`（带 `/dev/pts` 与 `/dev/shm`）与 `/run`，并把时间状态只读绑定到 `/run/nvx/time`。这些挂载先于任何 live share 或 mapping，因为 `/run` 的 tmpfs 会遮住其下的共享。
- **View。** VM 级主机名；镜像自己的 machine ID，或 init 生成并只读绑定的 machine ID；以及契约或恢复记录指定 DNS 时覆盖镜像的 resolver 文件。
- **映射。** 宿主 export 挂载在 root 之外、运行时目录之下，仅客户机 root 用户可达。init 打开 root 描述符作为映射目标 root，加入运行时 `/run` 挂载，并创建拒绝保留目标的 mapper；它保留 export 的源 root。映射通过描述符绑定，而不是路径，因此两者都能跨越切换存活。
- **Helper。** 每个 helper 都在切换前运行，后续工作需要的每个描述符都在切换前打开：root 既没有 initramfs 的程序，也没有控制设备。PID 1 与 helper 的优先级高于所有执行。
- **一次切换。** init 把 root 移到 `/`，然后用 `chroot` 与 `chdir` 进入，只做一次。此后没有东西卸载 root，VM 通过 sync 与关机结束。切换前任一步失败，都会阻止工作负载并尝试反向卸载；无论清理结果如何，nvx-init 都会结束 VM。

## 运行执行

每次执行使用 VM 的工作负载凭据，并进入自己的进程组。正常结束时整个进程组被清理。需要内存或任务限制时，执行进入一个新的 cgroup；cgroup OOM 会杀死整个执行（`out-of-memory`，状态 137）。`--isolate` 为执行创建新的 PID、UTS、mount 命名空间与私有 `/proc`；它仍使用 VM root、映射与初始主机名。

工作负载默认身份是 `65534:65534`，没有补充组、capabilities，并设置 `no_new_privs`。工作目录在应用身份与 root 后解析；缺失、不可访问或不是目录会导致启动失败。

## 协调捕获

捕获由客户机发起。init 要：

1. 停止接受新的执行，等待正在进行的执行到达安全点；
2. 让设备进入静默状态，收集客户机侧需要保存的状态；
3. 调用 `guest::snapshot::capture`，按返回值处理成功、失败与处置；
4. 只在捕获边界明确、宿主确认后，允许 VM 退出。

`capture` 不驱动传输，也不关闭 VM；它只报告捕获如何结束。任何不确定的边界都不能发布为成功快照。

## 保持传输安静

控制台字节会计入端口退出，因此客户机应保持控制台安静。时间 ABI 只在启动阶段打印必要的 `NVX-TIME-ABI` 行；运行状态只在 `/sbin/nvx-time status` 请求时输出。测试 harness 会扫描控制台直到结束，出现 `NVX-TIME-ABI-VIOLATION` 或失败的一致性行会立即失败。

## 在 Ready 前完成恢复

恢复时，init 从 restore packet 取得 `GuestRestoreRecord`，在会话建立前应用。它：

1. 应用恢复的 root 与网络；
2. 挂载运行时；
3. 只为已发布的监听端口启动并保留 announcer；
4. 重播内核熵；
5. 修复时间，把停机时间计入启动时间与墙钟；
6. 完成一次切换，并在宿主请求时报告 Ready。

宿主收到 Ready 后才会发送映射表与工作负载。控制会话可能被替换，但一次 guest restore 要跨替换保留；它的截止时间锚定在修复确认上。

## 失败

失败按阶段归因：请求、宿主、快照、客户机修复，或无法归因。init 应使用 `guest::restore::RepairError::status` 与 `protocol::status` 定义的稳定状态结束 VM，让宿主能区分失败类别。不要用通用状态掩盖可诊断的失败。

## 重放

传输重置、控制会话替换或宿主重连都不应重放已经完成的空间构建、捕获或恢复。init 用记录中的事务 ID 与阶段判断哪些步骤已经提交；未提交的步骤可以重试，已提交的步骤只报告结果。
