---
title: 基准测试
description: 运行 NVX 的验收、性能、设备与快照基准，并理解指标与历史序列。
group: use
order: 4
---

NVX 使用 OpenVMM 的基准协调器，在 Linux/KVM、Linux/MSHV 与 Windows/WHP 上提供验收、诊断与性能套件。性能套件包含 21 个微虚拟机指标，以及 5 个设备操作速率指标；在 1 个 vCPU 时，CI 再加上 8 个 128 MiB shell 生命周期指标，共 34 个 p50 值。2、4、8 vCPU 只记录 `shell_snapshot_restore_512_mib`。

延迟与常驻内存（RSS）越低越好；吞吐与操作速率越高越好。

## 运行本地基准

先完成[构建](/docs/build/)。验收与诊断套件：

```bash
python3 scripts/nvx.py benchmark --suite boot --backend kvm
python3 scripts/nvx.py benchmark --suite e2e --backend kvm \
  --platform linux-kvm-baremetal --processors 1 --memory-mib 128 \
  --output data/runs/linux-kvm-baremetal/microvm-v3/1vcpu/acceptance.json
```

完整性能套件：

```bash
python3 scripts/nvx.py benchmark --suite performance \
  --backend kvm --platform linux-kvm-baremetal \
  --processors 1 --runs 5 --virtfs-runs 3 --skip-build \
  --output-dir data/runs/linux-kvm-baremetal/microvm-v3/1vcpu
```

Linux/MSHV 使用 `--backend mshv` 和匹配的 platform 名；Windows/WHP 使用 `--backend whp`。设备操作速率：

```bash
python3 scripts/nvx.py benchmark --suite device-io \
  --backend kvm --platform linux-kvm-baremetal \
  --processors 1 --skip-build \
  --output-dir data/runs/linux-kvm-baremetal/microvm-v3/1vcpu/device-io
```

快速冒烟测试可以加 `--warmups 0 --runs 1 --device-io-duration-seconds 1`。

高 vCPU 的恢复测试：

```bash
python3 scripts/nvx.py benchmark --suite shell-snapshot-restore \
  --backend kvm --platform linux-kvm-baremetal \
  --processors 8 --shell-memories 512 \
  --warmups 1 --runs 5 --skip-build \
  --output-dir data/runs/linux-kvm-baremetal/microvm-v3/8vcpu
```

## 套件

| 套件 | 命令 | 内容 |
| --- | --- | --- |
| Shell 生命周期 | `benchmark --suite e2e` | 冷启动、生成快照、恢复、拆解与峰值 RSS。 |
| 非 Python 工作负载 | `benchmark --suite performance` | 21 个指标，输出收集器兼容日志。 |
| 设备操作速率 | `benchmark --suite device-io` | 5 个随机存储与 UDP 往返操作速率。 |
| 冷启动 | `benchmark --suite cold-start` | 安静的 shell-ready 基线与单参数内核命令行变体。 |
| 虚拟文件系统 | `benchmark --suite virtfs` | 宿主目录吞吐与双向可见性。 |
| Shell 快照 | `benchmark --suite shell-snapshot` | 128、256、512 MiB 的冷启动与恢复对比。 |
| 仅恢复 | `benchmark --suite shell-snapshot-restore` | 先捕获，再只测选定内存的恢复延迟。 |
| 恢复时 vCPU 激活 | `benchmark --suite snapshot-restore-vcpu` | 一份 boot-online-1、capacity-8 快照在 1/2/4/8 在线目标上的恢复。 |
| 平台恢复 vCPU | `platform-snapshot-restore-vcpu` | 同上，但经过平台修复路径。 |
| 网络快照 | `benchmark --suite network-snapshot` | 网络就绪冷启动与恢复，并验证网关连通性。 |
| 快照生命周期 | `benchmark --suite snapshot-profile` | 保留捕获与恢复的原始阶段记录。 |
| 设备恢复 | `benchmark --suite device-restore-profile` | 控制台、网络和 virtio-fs 的主动与延迟恢复。 |

## 指标与历史

性能指标按平台、CPU 厂商、ABI 版本与 vCPU 数分开记录。历史 p50 在 `data/` 中：每个平台系列一个文件，AMD 与 Intel 不混为一条回归线，裸机与虚拟机也不混用。当前 CI 写入 `microvm-v3` 路径，避免与 ABI 1、2 的历史冲突。

CI 在六条系列上运行：KVM、MSHV、WHP 各自的 Intel 与 AMD 版本。每条系列由一个固定厂商的基准 runner 测量，runner 的 `data/<platform>-host.json` 记录 CPU 模型。基准只使用内置 CPU 配置档；没有内置配置档的 AMD CPU 不会被纳入基准。

## 收集与门禁

把一次完整套件收集成结果：

```bash
python3 scripts/nvx.py performance collect \
  --platform linux-kvm-baremetal \
  --commit HEAD \
  --input-dir data/runs/linux-kvm-baremetal/microvm-v3/1vcpu \
  --output-dir data/results
```

提交前做回归门禁：

```bash
python3 scripts/nvx.py performance gate --help
```

`performance` 还提供 `validate-openvmm`、`validate-workload`、`collect-openvmm`、`persist`、`check-host` 与 `storage-events`。CI 会校验基准宿主、持久化 p50，并在历史足够时比较回归；新系列先进入 warmup，累计十个点后才参与门禁。

## 方法

生命周期结果记录被测量的 OpenVMM 进程峰值 RSS：Linux 读取进程高水位，Windows 读取累计峰值工作集。协调器在 readiness marker 处采样一次；如果客户机在采样前退出，样本会丢弃并重试，最多三次，绝不替换成其他读数。

基准的客户机是基础 Alpine。Python 应用快照、Python-agent 控制台工作负载与预取实验不在受支持套件内，因为受支持的客户机构建不包含 Python initramfs。每个基准都固定内核命令行；恢复阶段不重新传命令行，而是延续快照中捕获的那一条。
