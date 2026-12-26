---
title: 打包与交付
description: 生成 NVX 二进制包、源码包与确定性归档，并满足许可证义务。
group: dev
order: 7
---

`package` 从构建好的 OpenVMM、`nvx` 可执行文件与客户机产物暂存发布目录，默认 `dist/<version>`。每个包要么是 binary-only，要么是 source-inclusive，必须明确选择。

每个包都包含 `nvx` 的发布构建：Linux 包中的 `bin/nvx` 是静态 `x86_64-unknown-linux-musl`，Windows 包中的 `bin/nvx.exe` 是带静态 C 运行时的 `x86_64-pc-windows-msvc`。`provenance/nvx.provenance.json` 把它绑定到 `nvx` 源码摘要、Rust 版本、目标与 `cli` feature；`SOURCE-MANIFEST.json` 的 `nvx` 节记录同样的信息与可执行文件 SHA-256。`package` 要求 `nvx/target/release/nvx[.exe]` 与 `build/` 中的来源信息，且来源信息必须表明它由当前检出的源码构建。

## Binary-only 包

```bash
python3 scripts/nvx.py package --binary-only
```

binary-only 需要显式确认，因为对应的 Linux、Alpine、Ubuntu 与 Azure Linux 源码必须单独发布。

## Source-inclusive 包

先实体化发布源码：

```bash
python3 scripts/nvx.py collect-sources
```

`collect-sources` 读取已构建客户机产物的包清单，因此先运行 `build-guest --guest all`。它需要内核、Alpine 与 Ubuntu 产物，不需要 Azure Linux 产物；还需要带 Linux engine 的 Docker（在 Alpine 容器中抓取并校验 Alpine 发行版源码、构建 Linux 源码归档）与 `gpgv`（认证 Ubuntu 源码索引）。

它会生成：

- `build/sources/linux`：打过补丁的 Linux 对应源码归档；
- `build/sources/alpine`：精确的 Alpine recipe 与发行版源码；
- `build/sources/ubuntu`：精确的 `.dsc` 与引用源码成员。

然后暂存包含四个源码产物的包：

```bash
python3 scripts/nvx.py package --include-source
```

```text
source/nvx-project-source-0.1.0.tar.gz
source/nvx-linux-source-7.3.7.tar.gz
source/nvx-alpine-source-0.1.0.tar.gz
source/nvx-ubuntu-source-0.1.0.tar.gz
```

`collect-sources` 不收集 Azure Linux 对应源码，因此 `--include-source` 会从暂存包与 `SOURCE-MANIFEST.json` 中省略 `initramfs-azurelinux.cpio.gz` 及其包清单。Azure Linux 客户机只从 binary-only 包分发，对应源码另行发布。

Linux 是 GPL-2.0-only，分发 `vmlinux` 必须提供完整对应源码。Alpine 包保留各自许可证；收集器使用每个已安装 APK 中嵌入的精确 aports commit，运行 `abuild fetch` 与 `abuild verify`。Ubuntu 收集器对两个清单中的精确 source package 名/版本去重，从 Canonical archive 下载 `.dsc` 与源码成员，通过签名 `InRelease` 与固定 Ubuntu archive keyring 校验每个源码索引，再校验索引中的 SHA-256。已离开 live suite 的精确版本通过 Launchpad 发布历史定位，并从签名的历史 `snapshot.ubuntu.com` 索引解析；绝不替换成更新的源码版本。

OpenVMM 是 MIT 许可：保留 notice，但仅因与 Linux 聚合并不要求发布其源码。`THIRD_PARTY_NOTICES.md` 列出每个第三方 crate 与运行时及其许可证。

## 发布归档

把暂存目录变成确定性归档：

```bash
python3 scripts/nvx.py archive-release \
  --source dist/0.1.0 \
  --destination dist/nvx-0.1.0.tar.gz
```

`archive-release` 在写入 `.tar.gz` 或 `.zip` 前，按 `SHA256SUMS` 校验暂存文件。`SHA256SUMS` 列出每个打包文件，包括 `bin/nvx[.exe]` 与来源信息；归档把 `bin/` 中的可执行文件标记为可执行。

`nvx download` 用 `SHA256SUMS` 校验包，然后把 OpenVMM、客户机产物（包括包声明的沙箱 scratch 模板）与来源信息安装到检出，全部成功或全部不安装。它保留检出中的 `nvx`，因为 `nvx` 由 Cargo 构建，因此也能安装尚未携带 `nvx` 的旧发布。若发布声明的 OpenVMM 契约与安装它的 `nvx` 不同，例如 microVM ABI、boot contract、time ABI、restore packet 或 control-session 版本，`download` 会警告并列出差异字段。

## CI 发布

CI 走 binary-only 路径。`linux-kvm`、`linux-mshv`、`windows-whp` 每个平台一个打包作业，用 `--binary-only` 暂存 `dist/nvx-<version>-<platform>`，带上对应操作系统的 `nvx` 构建与来源信息，Linux 归档为 `.tar.gz`，Windows 为 `.zip`。只有 `dev` push 上传归档；PR、合并组与完整运行只验证构建。

文档-only push 不生成平台包，也不生成开发发布；此时 `nvx download` 安装最近的第一父提交祖先的包。
