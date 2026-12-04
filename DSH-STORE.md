# DSH Store 提交说明

这个仓库现在只有一个 DSH Bundle：`dsh-plugins/dsh-phicoding`。
旧的 `dsh-design-skills` 已经移除，仓库不再包含第二个 DSH 插件。

上架时**必须**提交显式包路径（仓库根没有 `package.json`）：

`https://github.com/wlxms/dsh-phicoding/tree/main/dsh-plugins/dsh-phicoding`

DSH Store 的自动预检需要从固定 Commit 定位 manifest；单包后不会再出现
`SUBMISSION_PACKAGE_AMBIGUOUS` 的两个候选，但仓库根不是 DSH 包，仍不能只交根地址。

## 当前兼容声明

`dsh-phicoding/package.json` **不声明 DSH 版本要求**：

- `engines.node`: `>=18` —— 唯一的引擎约束
- `engines.dsh`: 不声明
- `dsh.compatibility.dsh`: `*`
- `dshReleases` / `dshOperations`: 不再使用

理由是**可判的**，不是姿态：`lib/index.js` 只 import Node 内建模块，向 `ctx.skills`
注册一个 provider；它不 import `@deepseek-ai/cordis`，也不调用任何随版本变化的宿主 API。
`peerDependencies` 里那条 cordis 约束因此一并删除——它是一条**假依赖**，只会把安装挡在
没有理由的版本上。本包本质是「一组技能 + 一套检查脚本」，装到哪个 DSH 上内容都相同。

`engines.dsh` 之所以删掉而不是写 `*`：宿主用 `satisfiesRange(runtime, constraint)` 判兼容，
而 `*` 在 npm 语义下**不匹配预发布版本**，运行时又常年是 `0.2.3-alpha.x`。留空才是真正的
"任意版本"——没有约束，就没有判定。没有问题时不要把它加回来。

## 一次性 Profile 冒烟

在**临时 `DSH_HOME`** 里做，不写真实 Profile：

```powershell
$env:DSH_HOME = Join-Path $env:TEMP ("dsh-compat-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $env:DSH_HOME | Out-Null

# 1) 安装
dsh plugin --profile compat add "H:\Git\dsh-mydsh\dsh-plugins\dsh-phicoding"
if ($LASTEXITCODE -ne 0) { throw 'install failed' }

# 2) 启动 / 读配置
dsh --profile compat --dump-config
if ($LASTEXITCODE -ne 0) { throw 'start failed' }

# 3) 卸载
dsh plugin --profile compat remove dsh-phicoding
if ($LASTEXITCODE -ne 0) { throw 'uninstall failed' }

# 4) 清理临时 Profile
Remove-Item -Recurse -Force $env:DSH_HOME
```

没有版本矩阵之后，这一步退化成**一次性冒烟**：在临时 Profile 里跑通 install / start /
uninstall 即可，不再有 `dshOperations` 要填。命令参数以你本机 DSH CLI 的
`dsh plugin --help` 为准；不同 DSH 版本的 remove 子命令可能略有差异。

## 复检

1. 把 manifest 和本文件推到默认分支；
2. 在提交表里填显式包路径（或重新提交该路径）；
3. 自动化会读取新的固定 Commit，重新检查 manifest / 兼容声明 / Bundle；
4. **不需要为了兼容证据强行升 SemVer**；源更新后旧 Commit 的证据不会沿用。

如果以后又拆出独立的 DSH 包，再为它单独提交显式包路径；当前只需提交
`dsh-phicoding` 这一个。
