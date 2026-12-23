#!/usr/bin/env node
// META_NAMING_02 - UE 类型的前缀必须与它所属的 UE 家族一致。
//
// UE 的对象模型靠首字母编码：
//
//   A    Actor（AActor 及其子类）
//   U    UObject（UObject 及其子类：组件、资产、库）
//   F    UStruct 结构体
//   S    Slate 控件
//   T    模板类
//
// 只有真正的 UE 类型才受这条约束：带 UClass / UStruct 属性，或者基类链
// 落到 UE 根类型（AActor / UActorComponent / UObject …）。纯 C# 类型即使
// 继承同首字母的外部类（Attribute、Stream、AIBase …）也不套 UE 家族前缀；
// 接口与枚举由 META_NAMING_01 管，这里不重复报。
//
// 家族判定仍然沿基类链走到终端：终端是 UE 根类型或符合 UE 终端范式时取首字母；
// UStruct 固定是 F 族；UClass 没有可判定的终端家族时默认 U 族。中间隔几层本工程
// 自己的基类也无所谓，一路走到底。
//
// **只对 UE 工程生效。** 工程里一个 UE 类型都没有时，这条按不适用跳过——
// 否则一个普通 C# 工程里 `class Monster : AIBase` 会被当成 Actor 族误报。
import { readFileSync } from 'node:fs'
import { namingPolicy } from '../../naming.mjs'

const args = process.argv.slice(2)
const facts = JSON.parse(readFileSync(args[args.indexOf('--facts') + 1], 'utf8'))
let config = {}
try {
  config = JSON.parse(readFileSync(args[args.indexOf('--config') + 1], 'utf8'))
} catch {
  // Defaults keep the universal UE family rule; a project adapter may replace
  // the root list or disable the family rule.
}
const naming = namingPolicy(config, 'cs')

const byName = new Map()
for (const type of facts.types) if (!byName.has(type.name)) byName.set(type.name, type)

// 按名字查类型。同名类型会让基类链走岔，认错家族就报错人——判不了就不判。
const seen = new Map()
for (const type of facts.types) seen.set(type.name, (seen.get(type.name) ?? 0) + 1)
const duplicated = [...seen].filter(([, count]) => count > 1).map(([name]) => name)
if (duplicated.length > 0) {
  console.log(`有同名类型（${duplicated.join(', ')}）—— 按名字查会串，先消除同名，跳过，不算通过。`)
  process.exit(3)
}

function bare(name) {
  if (!name) return null
  let text = String(name).trim()
  const generic = text.indexOf('<')
  if (generic >= 0) text = text.slice(0, generic)
  const dot = text.lastIndexOf('.')
  if (dot >= 0) text = text.slice(dot + 1)
  return text.replace(/\?$/, '').trim() || null
}

// [UClass] / [UStruct] 是 UE 反射属性的写法；也接受完整属性名和命名空间限定。
const attrName = (text) => String(text ?? '').split('(')[0].trim().split('.').pop()
function ueFlags(type) {
  const names = (type.attributes ?? []).map(attrName)
  return {
    uclass: names.includes('UClass') || names.includes('UClassAttribute'),
    ustruct: names.includes('UStruct') || names.includes('UStructAttribute'),
  }
}

// 沿基类链走到底：terminal 是工程外那个基类（没有基类时 null）；uclass 表示
// 自己或链上任一基类带 UClass 属性——继承 UClass 基类的类型同样是 UE 类型。
function origin(type) {
  const own = ueFlags(type)
  let current = type
  const guard = new Set()
  let uclass = false
  for (;;) {
    const flags = ueFlags(current)
    uclass ||= flags.uclass
    const base = bare(current.base)
    if (!base) return { terminal: null, uclass, own }
    if (guard.has(current.name)) return { terminal: base, uclass, own }
    guard.add(current.name)
    const up = byName.get(base)
    if (!up) return { terminal: base, uclass, own }
    current = up
  }
}

const roots = new Set(naming.family.roots)
const prefixes = naming.family.prefixes
const terminalShape = new RegExp(naming.family.terminalPattern)

// 枚举和接口由 META_NAMING_01 管；它们既不进闸门，也不报家族前缀。
const entries = facts.types
  .filter((type) => type.kind !== 'interface' && type.kind !== 'enum')
  .map((type) => ({ type, origin: origin(type) }))

const isUEType = (item) =>
  item.own.ustruct || item.uclass || (item.terminal !== null && roots.has(item.terminal))

if (!naming.family.enabled) {
  console.log('项目适配层关闭了 family 命名规则——跳过，不算通过。')
  process.exit(3)
}
if (!entries.some((entry) => isUEType(entry.origin))) {
  console.log('工程里没有 UE 类型（带 UClass / UStruct 属性，或继承 AActor / UObject / FTableRowBase …）—— 这条只对 UE 工程适用，跳过，不算通过。')
  process.exit(3)
}

function familyOf(item) {
  if (item.own.ustruct) return { family: 'F', fromTerminal: false }
  if (item.terminal) {
    const first = item.terminal[0]
    if (roots.has(item.terminal) && prefixes.includes(first)) {
      return { family: first, fromTerminal: true }
    }
    if (prefixes.includes(first) && terminalShape.test(item.terminal)) {
      return { family: first, fromTerminal: true }
    }
  }
  if (item.uclass) return { family: 'U', fromTerminal: false }
  return null
}

const hits = []
for (const { type, origin: item } of entries) {
  if (!isUEType(item)) continue
  const found = familyOf(item)
  if (!found) continue
  const { family, fromTerminal } = found
  if (type.name.startsWith(family)) continue
  const reason = fromTerminal
    ? `的基类链终点是 ${item.terminal}（${family} 族）`
    : item.own.ustruct
      ? '带 UStruct 属性（F 族）'
      : item.own.uclass
        ? '带 UClass 属性（U 族）'
        : '继承了带 UClass 属性的基类（U 族）'
  hits.push(`${type.file}:${type.line}  ${type.name} ${reason}，名字要以 ${family} 开头`)
}

for (const hit of hits) console.log(hit)
process.exit(hits.length === 0 ? 0 : 1)
