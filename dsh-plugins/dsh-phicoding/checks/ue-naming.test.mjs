#!/usr/bin/env node
// META_NAMING_02 的语义测试：UE 家族前缀。
//
// 只有真正的 UE 类型才受约束：带 UClass / UStruct 属性，或者基类链落到 UE 根
// 类型。每一族都要有正例与反例；另外几条边界必须验：**纯 C# 继承同首字母的
// 外部类型不误报**、**非 UE 工程按不适用跳过**、**接口与枚举不重复报**（那是
// META_NAMING_01 的活）、**UStruct / UClass 不依赖基类也能判**。
//
//   node ue-naming.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const cli = join(here, 'phicoding.mjs')

// 每个用例都自带一个"UE 锚点"，否则规则会按不适用跳过。
const cases = [
  {
    name: 'Actor 族正例：A 开头 → 放过',
    source: 'public class AMyActor : ACharacter { }',
    red: 0,
  },
  {
    name: 'Actor 族反例：不以 A 开头 → 违规',
    source: 'public class MyActor : ACharacter { }',
    red: 1,
    expect: /基类链终点是 ACharacter（A 族）/,
  },
  {
    name: 'UObject 族正例：U 开头 → 放过',
    source: 'public class UMyThing : UObject { }',
    red: 0,
  },
  {
    name: 'UObject 族反例：不以 U 开头 → 违规',
    source: 'public class MyThing : UObject { }',
    red: 1,
    expect: /（U 族）/,
  },
  {
    name: '隔一层本工程基类也能追到终端',
    source: 'public abstract class ABaseActor : AActor { }\npublic sealed class BadActor : ABaseActor { }',
    red: 1,
    expect: /BadActor 的基类链终点是 AActor（A 族）/,
  },
  {
    name: '结构体族 F：FTableRowBase 的子类要以 F 开头',
    source: 'public class MyRow : FTableRowBase { }',
    red: 1,
    expect: /（F 族）/,
  },
  {
    name: '接口与枚举不重复报（那是 META_NAMING_01 的活）',
    source: 'public class AMyActor : ACharacter { }\npublic interface Foo { }\npublic enum Kind { A }',
    red: 0,
  },
  {
    name: '非 UE 工程 → 不适用跳过，而不是误报',
    source: 'public class Monster : AIBase { }',
    skip: true,
  },
  {
    name: '纯 C# 继承外部非 UE 类型（Attribute / Stream）→ 不误报',
    source: 'public class AMyActor : ACharacter { }\npublic class MyThing : Attribute { }\npublic class MyStream : Stream { }',
    red: 0,
  },
  {
    name: 'UStruct 结构体没有 F 开头 → 违规',
    source: '[UStruct] public struct MyData { }',
    red: 1,
    expect: /MyData 带 UStruct 属性（F 族）.*名字要以 F 开头/,
  },
  {
    name: 'UStruct 结构体 F 开头 → 放过',
    source: '[UStruct] public struct FMyData { }',
    red: 0,
  },
  {
    name: 'UClass 类没有基类也没有 U 开头 → 违规',
    source: '[UClass] public class MyThing { }',
    red: 1,
    expect: /MyThing 带 UClass 属性（U 族）.*名字要以 U 开头/,
  },
  {
    name: 'UClass 类没有基类但 U 开头 → 放过',
    source: '[UClass] public class UMyThing { }',
    red: 0,
  },
  {
    name: 'UClass 继承 AActor 时家族由基类决定（U 开头仍然违规）',
    source: '[UClass] public class UMyActor : AActor { }',
    red: 1,
    expect: /UMyActor 的基类链终点是 AActor（A 族）.*名字要以 A 开头/,
  },
  {
    name: 'UClass 继承 AActor 且 A 开头 → 放过',
    source: '[UClass] public class AMyActor : AActor { }',
    red: 0,
  },
  {
    name: '继承 UClass 基类的类型也受 UE 家族约束',
    source: '[UClass] public class UMyBase { }\npublic class MyChild : UMyBase { }',
    red: 1,
    expect: /MyChild 继承了带 UClass 属性的基类（U 族）.*名字要以 U 开头/,
  },
]

const results = []

for (const item of cases) {
  const dir = await mkdtemp(join(tmpdir(), 'phicoding-ue-'))
  await mkdir(join(dir, '.phicoding'), { recursive: true })
  await writeFile(
    join(dir, '.phicoding', 'config.json'),
    JSON.stringify({ trunk: '.', variants: [], trunkComments: 'formatted', author: 'Administrator', plan: '' }),
  )
  await writeFile(join(dir, 'Types.cs'), `namespace T;\n\n${item.source}\n`)

  const result = spawnSync('node', [cli, '--root', dir, '--only', 'META_NAMING_02'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, DOTNET_NOLOGO: '1' },
  })
  const out = `${result.stdout ?? ''}${result.stderr ?? ''}`
  await rm(dir, { recursive: true, force: true })

  let ok
  if (item.skip) {
    ok = result.status === 0 && /skip\s+META_NAMING_02/.test(out) && /没有 UE 类型/.test(out)
  } else {
    const red = out.match(/^\s{3}RED\s+META_NAMING_02/m) ? 1 : 0
    const hitLines = out.split('\n').filter((line) => /名字要以 [AUFST] 开头/.test(line)).length
    const explained = !item.expect || item.expect.test(out)
    ok = red === item.red && hitLines === item.red && explained
  }

  results.push({ name: item.name, ok })
  console.log(`${ok ? '  ok   ' : '  FAIL '} ${item.name}`)
  if (!ok) {
    console.log(`         期望 ${item.skip ? '跳过' : item.red + ' 处'}`)
    console.log(out.split('\n').slice(-8).map((line) => `         ${line}`).join('\n'))
  }
}

const failed = results.filter((result) => !result.ok).length
console.log('')
console.log(failed === 0 ? `UE-NAMING-TEST=PASS  ${results.length} 项` : `UE-NAMING-TEST=FAILED  ${failed}/${results.length}`)
process.exit(failed === 0 ? 0 : 1)
