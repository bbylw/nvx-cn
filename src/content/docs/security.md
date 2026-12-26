---
title: 安全
description: 报告 NVX 漏洞的方式与安全边界。
group: dev
order: 10
---

## 报告漏洞

请不要通过公开 GitHub issue 报告安全漏洞。按 Microsoft 的标准安全策略报告：

- 阅读 [https://aka.ms/SECURITY.md](https://aka.ms/SECURITY.md) 中的指引；
- 使用其中给出的私密渠道，提供受影响版本、复现步骤、影响与可能的缓解；
- 不要在公开 issue、PR、讨论或社交媒体中披露细节，直到修复与公告协调完成。

## 安全边界

NVX 用硬件强制隔离运行不受信任的 Linux 工作负载。边界包括：

- **宿主/客户机**：客户机不能访问宿主内存、设备或文件，除非通过显式共享；
- **工作负载**：默认非 root 身份、无补充组、无 capabilities、`no_new_privs`，可选 PID/UTS/mount 命名空间；
- **网络**：默认无网络；只有显式策略发布监听端口或允许出站；
- **存储**：只读层与可写 scratch 分离；宿主映射通过描述符绑定，避免路径替换；
- **快照**：捕获的 RAM 与设备状态包含敏感数据，按机密数据处理；恢复只接受匹配的产物与记录。

NVX 不承诺防御恶意宿主、恶意 hypervisor 或物理攻击。客户机内核与 OpenVMM 的攻击面仍需按各自的安全策略评估。

## 依赖与供应链

- `nvx/Cargo.lock` 用校验和固定每个 crate；
- 客户机产物带包清单与来源摘要；
- 发布包的 `SHA256SUMS` 覆盖每个文件；
- `nvx download` 校验包后再安装；
- CI 验证固定输入与来源信息，发布暂存拒绝不匹配的清单。

## 对抗性测试

Copilot 驱动的对抗性 harness 用确定性客户机探针与独立 oracle 测试容纳边界，详见[对抗性测试](/docs/adversarial-testing/)。它不是 PR 门禁，也不运行不受信任的 fork 代码。
