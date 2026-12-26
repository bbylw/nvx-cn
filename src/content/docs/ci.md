---
title: 持续集成
description: NVX CI 的 runner、微虚拟机测试、产物交接、发布与变更分类。
group: dev
order: 4
---

NVX 的 GitHub Actions 工作流在 Azure 托管的 KVM、MSHV 与 WHP 自托管虚拟机上运行两层微虚拟机测试。每个后端有一个 runner 池，按操作系统、后端与 `virtual-machine` 标签区分，并带两种互斥角色之一。

除每个后端两个 runner 外，所有 runner 都带 `general`，非基准后端作业可以用其中任意一个，不必绑定特定宿主。剩下的两个按 CPU 厂商区分，带 `benchmark` 而不是 `general`，各自专用于本厂商性能系列的平台作业。这样长时间作业不会拖延平台测量，也让每条性能系列始终在同一台 VM 上测量。

## 作业图

- `nvx-microvm-tests-{kvm,mshv,whp}`：默认套件，使用 Alpine initramfs，按大约相等的时长分片并行，每片一个 runner。
- `nvx-microvm-guests-{kvm,mshv,whp}`：客户机 smoke 与沙箱步骤，包括公共受管沙箱验收、Ubuntu 客户机测试、单 vCPU Azure Linux smoke 与 Ubuntu 沙箱步骤。只有这些步骤读取 Ubuntu 与 Azure Linux 产物。
- 调试内核作业跳过 Ubuntu 与 Azure Linux 测试。
- 每个作业上传自己的失败日志与 `test-microvm` 场景时长报告，无论通过、失败还是取消。

每个 harness 启动都会扫描 OpenVMM 控制台中的时间 ABI 输出。出现 `NVX-TIME-ABI-VIOLATION` 或失败的一致性行会立即以客户机代码与细节失败。客户机保持控制台安静，因为每个控制台字节都要付出一次端口退出。测试 runner 在每次冷启动后、任何其他输入之前查询 `/sbin/nvx-time status`，最多等待 30 秒。

## 微虚拟机测试

本地运行默认套件：

```bash
python3 scripts/nvx.py test-microvm --scenario vm-lifecycle
python3 scripts/nvx.py test-microvm --scenario vm-steps
```

指定后端与场景：

```bash
python3 scripts/nvx.py test-microvm --backend kvm --scenario smp
python3 scripts/nvx.py test-microvm --backend whp --scenario managed-lifecycle
```

测试覆盖 Linux direct boot、SMP、virtio、sandbox、快照、网络、文件系统、工作负载身份与受管生命周期。场景按后端与客户机选择；Alpine 专属的控制场景会对 Ubuntu 明确拒绝，而不是偷偷替换客户机。

### 分片与产物交接

默认套件按场景时长分成多个 shard，各 shard 并行，每片一个 runner。Ubuntu 与 Azure Linux 产物只在客户机与沙箱作业中使用，因此只有这些作业等待产物；其他作业不因客户机产物阻塞。每个作业的时长报告以 `nvx-microvm-durations-...` 命名上传，保留 30 天。

### 并发与取消

`dev` 上的 push 与 PR 运行共享自托管 runner 池。新 push 会取消同一 PR 正在进行的运行；转换为 draft 不会取消。合并队列会在最新 `dev` 上再次运行 `Required status check`，然后以 merge commit 合入。

## OpenVMM CI

CI 不运行 OpenVMM 自己的测试；OpenVMM 的 checkin gate 在它自己的 runner 上测试固定的 `feature/microvm/dev` 修订。GitHub 托管的 `openvmm-ci` 作业检查覆盖 NVX 使用面的 OpenVMM 作业是否通过。

## 变更分类

工作流按变更路径选择套件。只改 `doc/` 或以 `.md` 结尾的文档提交会跳过平台与打包作业，因此不会生成发布包与开发发布；此时 `nvx download` 会安装最近的第一父提交祖先的发布包。

涉及客户机、内核、OpenVMM 或构建输入的变更会重建对应客户机产物；涉及 `nvx/` 的变更会运行 Rust 检查、CLI 测试、公开 API 快照与 musl 客户机二进制检查。测试变更会触发 `tests-modified` 标签与评论。

## 发布

每个平台（`linux-kvm`、`linux-mshv`、`windows-whp`）的打包作业用 `package --binary-only` 暂存 `dist/nvx-<version>-<platform>`，Linux 归档为 `.tar.gz`，Windows 为 `.zip`。只有 `dev` push 会上传归档；PR、合并组与完整运行只验证能构建，不发布。

开发发布标签为 `v<VERSION>-dev.<commit 前 12 位>`。打包作业确认每个包在发布前包含 OpenVMM 与 `nvx`。文档-only push 不生成包，因此对应提交没有开发发布。

## Rust crate

`nvx` crate 以 preview 发布到 crates.io。夜间 CI 在 crate 变化时把 `dev` 发布为下一个预发布版，例如 `0.2.0-alpha.2`。`cargo install --locked` 读取包内锁文件；公开 API 在 Linux 与 Windows 上的快照由 CI 检查。

## 覆盖率与模块图

CI 运行 `nvx` 自身测试的覆盖率、KVM 微虚拟机场景覆盖率、按需变异测试与 Python 工具覆盖率。模块图每晚由 `scripts/module_diagrams.py` 重新生成，变化时提交到 `dev`；见[模块图](/docs/modules/)。

## 本地质量检查

提交前运行：

```bash
python3 scripts/local_gates.py --base origin/dev
python3 scripts/local_gates.py --base origin/dev --run
```

前者列出变更选中的门禁与命令，后者直接运行。Python 使用 Ruff、Pyright 与 Specula wiring 测试；shell 使用 ShellCheck 与 shfmt；Markdown 检查相对链接与锚点；`nvx/` 使用 rustfmt、Clippy、rustdoc、测试、最低 Rust 版本、macOS 检查与公开 API 快照。
