---
title: OpenVMM 合并路线图
description: NVX 的 microVM 提交如何在 microsoft/openvmm 上分组、合入 OpenVMM 主线与发布。
group: dev
order: 9
---

`microsoft/openvmm` 的 `feature/microvm/dev` 在 OpenVMM 主线 `main` 之上承载 NVX 的 microVM 提交，NVX 固定它的一个修订。路线图按 fork base 起的位置给这些提交编号，分成 PR01–PR33，标记只留在 fork 的工作（例如 NVX 自己的快照 profiling），并记录主线已合并内容与链的每个发布。

`python3 scripts/openvmm_pin.py check-roadmap` 用 Git 检查位置与提交 ID 是否与路线图一致。

## 范围

- OpenVMM fork base：`1f64ee1b669708b2938e2c66333b7cb9502c881f`，2026-12-18 的 OpenVMM 主线。v12.0 重组把链从 `2add7be6075e6346536c0462b650c6045359c8c1`（v11.0 fork base）移到这里。
- 映射的 fork tip：`00f9fdac08c810ffd87ef96b73b3e97e57ea91b0`，位置 244，`feature/microvm/release/v12.0` 的 head。图、PR 摘要与精确映射覆盖 001–244，因此直到映射 tip 没有未分配位置。
- NVX 固定的 OpenVMM 修订：`0cbac6f7537a10516501fd2743a2a2c6aa46b85f`，位置 247，比映射 tip 多三个提交。`microsoft/openvmm#5655` 在 `00f9fdac0` 上提出 245–247。
- OpenVMM 主线：`1f64ee1b669708b2938e2c66333b7cb9502c881f`（2026-12-18），即 fork base 本身。

## 图例

| 类别 | 含义 |
| --- | --- |
| U | 可独立合入主线。 |
| P | 作为已接受的 microVM profile 的一部分合入主线。 |
| N | NVX 产品策略；除非泛化，否则只留在 fork。 |
| F | 只留在 fork。 |

提交组还有层级：T1 是主线要得到可工作、可靠的 microVM 所必需，没有它 microVM 无法正确捕获/恢复，或客户机可能耗尽宿主内存；T2 是其他修复；T3 是可选工作；W 是从主线计划撤回的提交。只服务 NVX 自己工具（如快照 profiling 与基准）的内容只留在 fork，不在任何主线提交组。

图中 `PR13:037-038` 表示路线图 PR13 的位置 037–038；一个标签含多个 PR 表示提交组合并这些 PR 的指定位置。箭头从前提指向需要它的组；只有来自 OpenVMM 主线的箭头的组可以单独上 main。

## 提交分组

- **Wave 0**：已打开的 OpenVMM PR，例如 `PR09:010` 的启动回滚与可失败 resume。
- **Wave 1（关键）**：快照发布、virtio 设备状态、TAP 队列静默、virtio-fs inode 别名、VP 状态修复、FUSE 边界、控制台持久化、virtio-net 持久化、私有 CoW 恢复、RTC/PIT 状态、失败停止与启动确认。
- **Wave 2（修复）**：状态单元清单、VM 时间边界、MSHV `RUN_VP`、请求检查、`SETATTR` 时间、FUSE 回复、chipset 修复与宿主修复。
- **Wave 3（可选）**：性能、诊断与不在关键路径的清理。
- **Fork-only**：NVX 快照 profiling、基准与发布工具。

## 提交计划

提交计划按关键性分层，列出每组 PR 提交的基础、检查、已合入主线的变更、撤回、fork-only 提交与重叠的 OpenVMM PR。顺序遵循依赖：先设备状态与队列静默，再快照发布与恢复，最后可选修复。

主线已合并的内容从计划中移除，但仍保留在路线图历史中。撤回的提交不再提交；只留在 fork 的提交不进入主线队列。

## 链

`chain.md` 记录实际分支 DAG 与映射 tip 之后的提交。v12.0 重组丢弃 v11.0 的位置 003、005、043，因此 PR14 没有提交；v11.0 的 248、249（PR28 在映射 tip 之后的 fixup）折叠进 116。

## 主线状态

`upstream.md` 记录已落地提交、打开的 OpenVMM PR 与 fork base 之后的 OpenVMM 主线。五个在 2026-12-07 与 2026-12-10 打开的 OpenVMM PR 提出 037、119、154 或其部分，采用适配 OpenVMM 主线的形式；另有 040 的另一种实现。链保留自己的版本。

## 发布

`releases/` 记录链的每次 rebase 与重组、冲突与修复去向。v12.0 是最新重组；v11.0 的最后一个 NVX pin 是 `b9b0416dff02abbba87501629627a61220ed52b4`。

## 设备恢复契约

`device-restore-contract.md` 说明设备的 restore、start 与 stop 各自做什么，以及链如何实现它们。设备必须在 restore 后显式 start，stop 要幂等；客户机恢复记录与宿主设备状态要分开。
