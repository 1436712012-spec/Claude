# Arcana · 咒文法阵

把一小段递归程序编译成一张**会运转的魔法阵**。

- 程序的语法树排成径向法阵：输入（数字、变量）在外环，运算一层层收向阵心，阵心就是返回值。
- 法阵外环用符文写着这段咒语自己的源码；数字用中世纪**西多会修士数字**（Cistercian numerals）书写；每个参数有一枚印章，用虚线通道连到用到它的变量。
- 施放时解释器记录完整的执行轨迹：能量按真实的求值顺序从外环流向阵心，`if` 只点亮被选中的分支，`and / or` 短路时右侧保持黯淡。
- 每次调用召唤出一张新的子法阵。整场执行排成一幅曼荼罗：`fib` 长成二叉分形，`hanoi` 是完美对称的满二叉，阶乘和考拉兹会卷成对数螺线。
- 画面是时间的纯函数，可以任意拖动时间轴前进后退。镜头会追着正在工作的法阵飞行和旋转。
- 运行时错误会让法阵在出错的节点裂开；每一步都有对应的音色（Web Audio 合成）；每个咒语的法阵都能导出为 SVG 印记。

## 咒文语言

```
# 注释
spell fib(n) =
  if n < 2 then n
  else fib(n - 1) + fib(n - 2)

cast fib(7)
```

| 结构 | 写法 |
| --- | --- |
| 定义咒语 | `spell 名字(参数, ...) = 表达式` |
| 施放（每段一次） | `cast 表达式` |
| 条件 | `if c then a else b` |
| 绑定 | `let x = e in body` |
| 运算 | `+ - * / % ^`、`== != < <= > >=`、`and or not`（也可写 `&& || !`） |
| 内建 | `abs floor ceil round sqrt min max` |
| 中文关键字 | `咒 施 若 则 否则 令 于 且 或 非 真 假` |

中文输入法打出的全角括号、逗号和运算符可以直接使用。

## 运行

- **直接打开**：`dist/index.html` 是打包好的单文件，双击就能在浏览器里运行。
- **开发**：`npm run dev`，然后访问 `http://localhost:5173/`（以 ES 模块方式加载 `src/`）。
- **打包**：`npm install && npm run build`，会生成 `dist/index.html` 和 `dist/artifact.html`。
- **测试**：`npm test`（Node 内置测试运行器，不需要额外依赖）。

快捷键：`Ctrl/⌘ + Enter` 施放，`空格` 播放/暂停，`← →` 逐步，`Home` 回到开头，`F` 跟随，`O` 全景，`L` 原文标签，`M` 声音。也可以在地址后加 `#hanoi`、`#collatz` 这样的锚点，直接打开对应示例。

## 结构

```
src/
  lang/       lexer.js  parser.js (Pratt 解析 + 静态绑定解析)  interpreter.js (带轨迹的求值器)  examples.js
  sigil/      layout.js (语法树 → 法阵几何)  glyphs.js (符文 / 运算符 / 西多会数字)  svg.js  random.js
  stage/      mandala.js (调用树 → 曼荼罗)  schedule.js (轨迹 → 时间轴)  renderer.js  atlas.js  camera.js  themes.js
  audio/      chimes.js
  ui/         editor.js  timeline.js
  main.js     styles.css
test/         lang.test.js  geometry.test.js
```

几个值得一提的设计：

- **曼荼罗按扇区布局。** 每个调用占据一个扇区，子调用按子树大小分割父扇区，并且一定落在父法阵外缘之外；圆的半径受扇区角宽约束（`r/ρ ≤ sin(半角)`），所以从构造上保证任意两个圆不重叠。测试会对 fib(12)、hanoi(8)、长度 200 的链等情形逐对验证这一点。链式递归在整圈扇区里改走对数螺线，`Δθ ∝ Δρ/ρ`。
- **每个节点在一个调用里最多求值一次**（没有循环，重复只能靠递归），所以每张法阵的动画状态只是两组时间戳数组，渲染时逐帧从时间直接算出。
- **大法阵用矢量绘制，小法阵用预渲染贴图。** 每个咒语的三层（符文环、星芒、核心）各有 64 到 512 像素的贴图，星夜主题下贴图里预先烘焙了辉光。
