---
title: 用例矩阵
description: NVX 删除 runtime adapter 后，原有测试、CI、文档与微虚拟机场景各自的去向。
group: dev
order: 5
---

NVX 在替代验收通过后删除了 runtime adapter `tests/runtime-adapter`。这份矩阵给 adapter 的每个测试、CI 与文档测试，以及每个微虚拟机场景一个明确去向：

- **kept**：测试保持原样，不依赖 adapter 运行。
- **rewritten**：其他测试检查同样的内容；行中列出替代测试，或列出后续 PR 的切片。
- **retired**：检查的内容离开 NVX，没有替代。

## 总量

| 部分 | 测试数 | Kept | Rewritten | Retired |
| --- | ---: | ---: | ---: | ---: |
| Adapter 场景 | 157 | 0 | 112 | 45 |
| Adapter 其他测试 | 169 | 0 | 9 | 160 |
| 微虚拟机场景 | 54 | 50 | 3 | 1 |
| CI | 69 | 42 | 3 | 24 |
| 文档 | 36 | 18 | 2 | 16 |

## Adapter 场景

`scenarios.txt` 原有 157 个场景，在 KVM、MSHV 与 WHP 上运行。它们按能力分组：

| 组 | 数量 | 主要内容 |
| --- | ---: | --- |
| `template_capture` | 3 | 模板捕获的类别与输入、修复延迟、模板创建前拒绝。 |
| `template_operations` | 4 | 模板 store 的刷新、列举、检查与操作命令行。 |
| `clone_start` | 11 | clone 的网络、记录、资源、时间、镜像、共享与启动拒绝。 |
| `host_session` | 26 | 宿主程序的控制会话、状态与错误。 |
| `staged_images` | 4 | 暂存镜像的边界与校验。 |
| `layered_launch` | 16 | 分层 root 的启动、共享与视图。 |
| `vm_restart` | 3 | VM 重启后的连接与状态。 |
| `vm_steps` | 3 | VM 启动步骤。 |
| `vm_layered` | 43 | 分层 VM 的完整生命周期。 |
| `vm_template` | 8 | 模板 VM 的捕获与恢复。 |
| `vm_clone` | 36 | clone 的恢复、修复与并发。 |

模板 store、generation、lease 与旧 clone 记录随旧路径一起退出；它们检查的行为由 `nvx` 库的 `Prepared`、`Snapshot`、`restore::RestoreMachine` 与 `agent::Agent` 测试替代。启动前的网络/共享拒绝由 `nvx/tests/cli.rs` 与 `host/filesystem` 测试覆盖。

## 微虚拟机场景

当前 54 个微虚拟机场景中，50 个保留，3 个重写，1 个退出。场景按后端运行：

- **冷启动**：12 个冷启动单元，EROFS 与 GPT 镜像各配 scratch 或 RAM upper，在 KVM、MSHV 与 WHP 上运行。
- **快照**：捕获、打开、用 nvx-init 恢复、在 CLI 锁下并发恢复同一快照，并检查失败恢复的归因。
- **网络**：`untiered-network-policy` 在真实 VM 上运行命名快照的恢复网络策略。
- **生命周期**：`vm-lifecycle` 通过公开 API 创建、spawn、重新附着并停止 VM；`managed-lifecycle` 与 `agent-workload` 覆盖受管沙箱与代理。
- **SMP**：`smp`、`smp-snapshot`、`restore-processors` 运行跨 vCPU 的 warp probe，每个 CPU 对在 1 µs 偏斜界限内。
- **客户机**：Ubuntu 与 Azure Linux 的启动、身份、控制台、网络、快照与工作负载身份。

## CI 与文档

CI 的 69 个测试中 42 个保留，主要覆盖工作流结构、发布打包、runner 设置、变更分类与安全检查；3 个重写为新的作业图检查；24 个随 adapter 或旧发布路径退出。

文档的 36 个检查中 18 个保留，覆盖 Markdown 链接、锚点、`doc/` 路径与命令示例；2 个重写为 `nvx` CLI 的 `--help` 检查；16 个随旧 `nvx.py` 命令、`nvx-rs` 与 adapter 文档退出。

## 维护

矩阵是固定清单，列出添加时的测试。改变其中一个测试的 PR 要更新对应行。若某行引用的测试随后被删除，该 PR 要在矩阵中给这个测试新的去向，而不是留下失效引用。

完整逐项表格与每个场景的替代测试名见 [Case matrix](https://github.com/microsoft/nvx/blob/dev/doc/acceptance-case-matrix.md)。
