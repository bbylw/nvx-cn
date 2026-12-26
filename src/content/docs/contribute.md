---
title: 参与贡献
description: 向 NVX 提交改动的流程、提交规范、质量门禁、测试所有权与 OpenVMM 变更路径。
group: dev
order: 8
---

NVX 以 pull request 形式接受对 `dev` 分支的贡献。本页覆盖工作流、评审者期望的约定、质量门禁、测试所有权与布局，以及 OpenVMM 改动如何进入 NVX。

## 工作流

1. 连同 OpenVMM 子模块克隆代码库，并运行 `scripts/nvx.py verify`。
2. 从 `dev` 创建主题分支。
3. 连同测试与文档完成改动，运行覆盖它的[质量门禁](#质量门禁)与[测试](#测试所有权)。
4. 以 draft 或 ready 形式向 `dev` 开 pull request。
5. 处理评审，直到满足合并规则。
6. 用 `gh pr merge NUMBER` 或页面上的 **Merge when ready** 排队。

`dev` 的分支规则要求：最近一次 push 由非 pusher 的维护者批准；每个评审线程解决；`Required status check` 通过，即改动调度的每个作业都成功。Copilot 评审每次 push，包括 draft。PR 通过 GitHub merge queue 合并，queue 会在最新 `dev` 上再次运行 `Required status check`，并以 merge commit 合入，因此分支上的每个提交都会进入 `dev`。

需要 OpenVMM deploy key 或 hypervisor runner 的作业，包括 NVX CLI 测试，只对 push、merge group、计划与手动完整运行，以及同代码库 PR 运行。来自 fork 的 PR 运行其余 GitHub 托管检查；维护者可以在 `microsoft/nvx` 分支上暂存以运行全部。merge group 始终在 `microsoft/nvx` 中运行，因此排队 fork 的 PR 会在合并前用 deploy key 与 hypervisor runner 运行其代码。

## 提交与 pull request

| 项目 | 约定 |
| --- | --- |
| 提交标题 | `area: summary`，`area` 是变化的组件、命令或目录，如 `doc`、`ci`、`guest`、`sandbox`、`openvmm`。summary 以小写祈使动词开头，结尾不加句号：`ci: run each OpenVMM suite only when its inputs change`。 |
| 提交正文 | 标题不足以说明时，写清改了什么与为什么。 |
| PR 标题 | 单提交 PR 用该提交标题；否则用同形式的摘要。 |
| PR 正文 | 按模板写 **What does this pull request change?**、**Why is this change needed?**、**How was this change validated?**（列出运行的检查与留给 CI 的门禁，例如无法测试的后端）与 **Checklist**。`check_test_changes.py` 列出测试变更时加 **Changes to existing tests**；`openvmm` gitlink 移动时加 **OpenVMM pin**。 |
| Issue 引用 | 每个 PR 在描述第一行引用本项目 issue：完成写 `Closes #N` 或 `Fixes #N`，否则写 `Part of #N` 或 `Refs #N`。没有 issue 覆盖时先开一个。Issue link 工作流会给未引用的 PR 打 `needs-issue`；确实不需要的由维护者打 `no-issue`。 |
| 评审线程 | 用处理该评论的提交回复，或给出无需改动的证据；PR head 包含该结果后解决线程。`scripts/pr_threads.py` 列出线程并检查回复与解决。 |

`data/*.csv` 的性能历史留给 CI：成功的 `dev` push 记录结果，夜间完整运行追加。

## 依赖更新

Dependabot 为工作流与复合 action 中的 GitHub Actions、`requirements-dev.txt` 与 `scripts/setup/azure/requirements.txt` 中的 Python 包，以及 `nvx/Cargo.lock` 中的 Rust 依赖提出更新。配置到达 `dev` 后生效：Actions 周一 09:00 UTC、Python 10:00 UTC、Rust 11:00 UTC 检查；例行发布后等待七天再提出。

每个生态允许一个打开的版本更新 PR，总共三个。minor 与 patch 在各生态内分组，major 保持独立。安全更新保持启用，使用 GitHub 的独立限额，不受例行冷却影响。

评审 bot 的 release note、依赖 diff 与 CI 结果，不要期待它填写 PR 模板。Rust 更新只改锁文件：直接与间接依赖可以在现有要求内移动，但改变要求或最低 Rust/Python 版本是单独决策。维护者补上更新所需的后续提交，例如新的 Ruff/Pyright 修复，并重跑受影响的检查；不要为了接受更新而弱化检查。

与其他构建输入一起移动的依赖不走 Dependabot：

- Rust 通过协调的 Rust toolchain 流程更新，包括先准备 runner。
- OpenVMM 通过 pin promotion 更新。
- Docker base image 与其相关输入一起更新：Rust builder 跟随 toolchain pin，Azure Linux 镜像变化同时更新包锁与 source manifest。
- 校验和固定的 setup 工具通过 `scripts/setup/README.md` 的 Tool versions 更新。
- shell linter 镜像 pin 在 `check-quality` 中显式更新，并评审 lint 变化。

## Draft 与 Ready

PR 在打开、重新打开、push 或标记 ready 时运行 CI，无论 base；draft 期间跳过 lint、build 与测试作业。基于其他分支的 stacked PR 有自己的检查，GitHub 把它重定向到 `dev` 时保留。新 push 取消进行中的 PR 运行；转回 draft 不取消。ready 且改动不止文档的 PR 会在共享 KVM、MSHV、WHP runner 池上运行改动选中的 hypervisor 作业。

- 改动不止文档、尚未通过覆盖它的质量门禁与测试时，开 **Draft**。
- 其余情况开 **Ready**。只改 `doc/` 或以 `.md` 结尾的文档改动会跳过客户机产物、OpenVMM 构建与所有 hypervisor 作业。

## 质量门禁

CI 在 GitHub 托管 runner 上运行这些检查。push 前运行覆盖改动的检查：

```bash
python3 scripts/local_gates.py --base origin/dev
python3 scripts/local_gates.py --base origin/dev --run
```

| 代码 | 检查 | 定义 |
| --- | --- | --- |
| `scripts/` 与 `.github/specula/` 中的 Python | Ruff lint/format（88 列）、Pyright strict（Linux 与 Windows API）、Specula wiring 测试。目标 Python 3.10。 | `check-quality`、`pyproject.toml` |
| 客户机、setup 与 CI shell | ShellCheck；shfmt 四空格缩进与缩进 `case` 分支。除按 Bash 检查外，脚本是 POSIX `sh`。 | `check-quality` |
| Windows PowerShell | 语法检查。 | `check-quality` |
| Markdown 与 `doc/` | 每个相对链接与图片解析到受跟踪文件，每个锚点解析到 GitHub 生成的标题 slug（忽略代码）。受跟踪文件提到的每个 `doc/` 路径也要解析，`DOC_PATH_FIXTURES` 中的测试 fixture 除外。 | `check_markdown_links.py` |
| 测试 | 每个测试在测试文件中，生产文件只保留 allowlist 允许的测试钩子。 | `check_test_layout.py` |
| `kernel/config-microvm` | 功能清单中每个设置成立，配置设置的每个其他符号记录在 `config-microvm.derived`。 | `check-kernel-config` |
| `nvx/` | rustfmt、Clippy 与 rustdoc（warnings denied）、仅 `serde`/`agent`/`cli`/`testing` feature 的 Clippy、测试、最低 Rust 版本、macOS 检查、`nvx/public-api/` 中的公开 API 快照，以及 musl lint、测试、构建、摘要清单与静态 ELF 检查。 | `check-nvx`、`public_api.py` |
| NVX CLI | 编译 `scripts/`，运行每个 `scripts/test_*.py` 与 skills 脚本测试，检查命令帮助（Linux 与 Windows），并把 `nvx/tests/vectors/openvmm/` 中的协议向量与 `nvx/src/host/cli/cpu_generations.json` 中的内置 CPU 配置身份与子模块文件比较。 | `validate-nvx`、`ci.yml` |

公开 API 改动要更新 `nvx/public-api/` 中 Linux 与 Windows 的快照：

```bash
python3 scripts/public_api.py
python3 scripts/public_api.py --update
```

第一条检查快照，第二条重写。脚本用 `rust-toolchain.toml` 固定的 Rust 构建 rustdoc JSON，并加入 musl 与 MSVC 目标。

### 本地质量检查

```bash
python3 -m pip install --requirement requirements-dev.txt
```

Python 3.11 及以上还会安装 coverage.py。用平台包管理器安装 ShellCheck 0.11.0 与 shfmt 3.12.0。Windows 上：

```powershell
python -m pip install --requirement requirements-dev.txt
winget install --id koalaman.shellcheck --exact --version 0.11.0
winget install --id mvdan.shfmt --exact --version 3.12.0
```

然后从 Bash 运行 lint 与格式检查；Windows 上如启动器是 `python`，用它替代 `python3`。

## 测试所有权

每个测试文件属于它测试的模块。测试与生产代码同目录时，文件名是 `<module>_tests.rs` 或 `tests.rs`；集成测试在 `nvx/tests/`。新增测试放到覆盖该行为的最近所有者处，不放到“杂项”文件。

测试要断言可观察契约，而不是实现细节。失败信息要说明期望与实际的差异。涉及时间、随机数、文件系统或网络的测试要可重复；不能依赖宿主时钟或外部服务。

## 局部质量检查

`python3 scripts/local_gates.py --base origin/dev --run` 运行的命令与 CI 一致。若只改文档，至少运行 Markdown 链接检查；若改 shell，运行 ShellCheck 与 shfmt；若改 Rust，运行 `cargo fmt --check`、`cargo clippy` 与相关测试。

## OpenVMM pin 提升

NVX 的 `openvmm` gitlink 固定 `feature/microvm/dev` 的一个修订。提升步骤：

1. 在 OpenVMM 检出中确认目标修订已通过 OpenVMM 自己的 checkin gate。
2. 更新子模块 gitlink 与 `doc/openvmm-upstream-roadmap/` 中记录的 pin。
3. 运行 `python3 scripts/openvmm_pin.py check-roadmap`，确认位置、提交 ID 与路线图一致。
4. 运行 `scripts/nvx.py verify` 与覆盖微虚拟机后端的测试。
5. 在 PR 中加 **OpenVMM pin** 节，说明旧/新修订、包含的 PR 与未能测试的后端。

## 链式 rebase

OpenVMM 主线移动后，fork 链需要 rebase。rebase 保留每个提交的意图，解决冲突时优先采用主线实现；NVX 专属的 fork-only 提交保持在链尾。每轮 rebase 更新路线图的 release 记录与 pin，并运行完整质量门禁。不要把 rebase 与功能改动混在一个 PR。
