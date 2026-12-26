---
title: 模块图
description: nvx crate 的公开模块、包含关系与依赖关系。
group: dev
order: 3
---

这些图由 `cargo-modules` 与 Graphviz 生成，覆盖 `nvx` crate 在 Linux（`x86_64-unknown-linux-musl`）与 Windows（`x86_64-pc-windows-msvc`）上的公开 API，构建时启用 `cli`、`testing` 与 `guest` feature。每个框是一个公开模块；图省略私有模块、测试、二进制与其他 crate。

CI 每晚重新生成模块图，并在变化时提交到 `dev`。

## 总览

crate 的顶层模块，以及每个模块持有的内容与包含的模块数量。

![nvx crate 顶层模块总览](/modules/overview.svg)

## 依赖

顶层模块之间的使用关系。箭头从使用方指向被使用方，数字表示两个模块之间成对的使用关系数量。crate 自己的箭头是 re-export；同一顶层模块内部的使用与图中省略模块的使用不计入。

![nvx crate 顶层模块依赖](/modules/dependencies.svg)

## 层次

每个顶层模块包含的模块。箭头从容器指向被包含的模块。

### `nvx::guest`

`nvx::guest` 包含 7 个模块，覆盖客户机控制连接、终端、时间 ABI、快照、恢复、重播与映射。

![nvx::guest 的模块](/modules/nvx-guest.svg)

### `nvx::host`

`nvx::host` 包含 10 个模块，覆盖运行时、VM、agent、快照、配置、恢复、网络、文件系统、进程与报告。

![nvx::host 的模块](/modules/nvx-host.svg)

### `nvx::net`

`nvx::net` 包含 1 个模块：CIDR 网络、主机名、客户机地址与网关。

![nvx::net 的模块](/modules/nvx-net.svg)

### `nvx::protocol`

`nvx::protocol` 包含 8 个模块，覆盖命令行、export、maps、restore-ready、root、share、status 与 view。

![nvx::protocol 的模块](/modules/nvx-protocol.svg)

## 读图

- 颜色按 crate 中的位置区分：宿主与客户机共享、宿主、客户机。
- 标注平台的模块只在对应平台构建，它包含的模块也同样受限。
- 公开 API 与每个条目的契约以 rustdoc 为准；模块图只表达结构，不替代类型文档。
- 修改公开 API 时，`nvx/public-api/` 下的 Linux 与 Windows 快照也要更新；CI 会检查差异。
