---
title: 对抗性测试
description: 用 Copilot 作为自适应策略师、以确定性客户机探针和有界执行器测试 NVX 的容纳边界。
group: dev
order: 6
---

NVX 有一套独立的对抗性 harness，只把 GitHub Copilot CLI 当作自适应策略师。Copilot 选择确定性的客户机探针；有类型的 broker、无凭据执行器、独立看门狗与现有微虚拟机测试 harness 保留对 NVX 的唯一控制权，并判定容纳是否成立。

这套测试补充确定性 PR 测试。它不是 PR 门禁，也不能运行不受信任的 fork 代码。

## 信任边界

控制器调用已经安装并认证的 `copilot` 可执行文件。它从不安装 Copilot CLI，也从不执行 `copilot login`。如果 `copilot --version` 或非交互式认证 smoke prompt 失败，预检失败。Copilot cloud setup 不安装也不认证 CLI，因此仅有准备好的云会话不满足前提。

每次策略师调用：

- 不提供工具与内置 MCP server；
- 不提供代码库自定义指令、远程控制或 `ask_user`；
- 不提供临时目录访问；
- 只给一个非交互 prompt 与有界输出；
- 使用 Copilot CLI 最低 30 credit 的会话上限；
- 另有控制器级 credit、动作数量与墙钟预算。

Copilot 收到可信案例目录、分类观察、覆盖率与剩余预算。客户机 stdout/stderr 在进入 prompt 前截断并 base64 编码。模型必须精确返回：

```json
{"schema_version":1,"case_id":"catalogued-case-id"}
```

控制器显式选择受跟踪的 `nvx-adversary` 自定义 agent，并关闭自主续跑，防止主 agent 动态委派、不转发候选目录或在动作外添加解释。broker 拒绝重复 JSON 属性、额外属性、未知或已完成案例、非法 UTF-8、超大响应与不支持的 schema 版本；被拒绝的响应从不执行。

模型不能提供命令、路径、环境变量、超时、资源限制或 oracle 结果。预算允许时，控制器可以发出有界修复 prompt，只包含拒绝原因与允许的精确标识符。

## 组件

### 控制器与类型化 broker

控制器拥有 Copilot 预检、预算、自适应循环、重放、前缀最小化、目标心跳与控制器产物。类型化 broker 加载受跟踪的案例目录，校验单动作 schema，记录每个接受的动作后再执行，校验执行器观察，并保持客户机文本编码。

初始目录只暴露确定性原语：

- `workload-isolation`：工作负载身份、capabilities、`no_new_privs`、命名空间、受管控制、存储别名与网络策略。
- `guest-isolation`：生命周期、异常退出、输出背压、virtio-net、中断进展与结构化拆解。
- `snapshot-isolation`：控制台、文件系统、scratch、网络、端点策略与 SMP 活动期间的捕获/恢复。

重复的受管执行、控制台、SMP、文件系统、内存增长与处理器前缀案例提供有界进程、信号、输出、CPU、磁盘、inode 与内存扰动，但不允许模型合成宿主代码。

每个原语映射到现有的 `test-microvm` 场景。这些场景复用确定性套件的 OpenVMM 进程、控制台与控制会话 harness、受管沙箱生命周期、严格控制台标记、不可变快照指纹与结构化 outcome report。预期的工作负载终止或刻意测试的客户机失败，只有在确定性场景识别预期结果且 OpenVMM 正确拆解时才通过。

### 执行器

专用执行器入口启动 JSON-lines 协议。执行器：

1. 要求精确的控制器 NVX commit；
2. 运行 `scripts/nvx.py verify`；
3. 在基线启动前校验并哈希内核、initramfs、initramfs 包清单、OpenVMM、场景运行的 `nvx` 及其来源文档；
4. 启动文件系统与网络 canary，以及看门狗；
5. 一旦 sticky oracle 记录文件系统或网络违规，拒绝之后所有场景或 canary 调度；
6. 启动并停止一台基线 VM；
7. 只运行本地可信案例目录映射的场景；
8. 超时或父进程正常退出后回收被容纳的后代进程树；
9. 在刷新的 opt-in journal 中记录每个启动的 OpenVMM PID；
10. 清点结构化 outcome report，保留完整日志；
11. 最终成功前再启动并停止一台新 VM。

初始化响应必须包含全部九个产物条目，包括 `nvx` 与 `nvx_provenance`；控制器校验每个路径、SHA-256 与大小。子测试进程只收到很小的环境白名单。

### oracle 与看门狗

文件系统 canary 在网络与文件系统命名空间中运行，检查客户机是否越过共享边界；网络 canary 检查是否出现未经允许的出站流量。看门狗独立于控制器与执行器，在预算耗尽、心跳丢失或测试进程不退出时终止受控进程树并保留证据。

## 运行活动

前提：已认证的 Copilot CLI、Linux 宿主、可用的 KVM 或 MSHV、完整构建产物与可信案例目录。典型调用：

```bash
python3 scripts/nvx.py test-adversarial --help
python3 scripts/nvx.py test-adversarial --campaign baseline
```

活动是有界的：墙钟、credit、动作数量与输出都有上限。控制器在每次接受动作前记录，因此失败后可以重放；重放只使用记录的确定性案例，不重新调用模型。

## 重放与最小化

失败时，控制器保留完整记录、目标日志、看门狗证据与最小化后的动作前缀。前缀最小化只删除不影响失败复现的步骤，不改变案例标识，不合成新命令。重放使用同一 commit、同一产物哈希与同一环境白名单。

## 产物

一次活动保留：

- 控制器事件日志与预算使用；
- broker 接受/拒绝记录；
- 每个案例的 stdout/stderr（截断、编码）；
- 文件系统与网络 canary 结果；
- OpenVMM outcome report 与完整日志；
- 看门狗终止记录；
- 重放所需的最小动作前缀。

产物按活动 ID 存放，不覆盖已有活动。敏感值不进入 prompt 或日志。

## CI 策略

对抗性活动是受信的计划或手动工作流，不是 PR 门禁。PR 只运行确定性测试与静态检查。活动只在受信分支或受信 fork 的 `microsoft/nvx` 镜像分支上运行；不运行不受信任的 fork 代码，也不把 Copilot 凭据暴露给测试目标。

## 边界

这套 harness 目前没有通过公共持久 `sandbox provision -> start -> exec -> stop` 命令序列驱动工作负载；该生命周期仍是 workload-adversary 模式完成前的要求。模型生成的脚本不支持。未来的生成器必须把输出放在一次性客户机或独立的一次性 builder 中，绝不能给策略师增加宿主 shell 访问。
