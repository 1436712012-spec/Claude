# T03：标准件 E —— 自定义导航栏组件

## 目标

实现一个在 iOS、Android、鸿蒙、iPad、PC 端都不错位的自定义导航栏组件：高度根据状态栏和胶囊按钮计算，取值失败时有兜底；返回按钮能正确处理「从分享卡片直接进入、没有上一页」的情况。

## 交付范围（只允许新增或修改这些文件）

- 新增 `prompts/wechat-miniprogram/reference/miniprogram/components/nav-bar/index.{json,wxml,wxss,ts}`
- 新增 `prompts/wechat-miniprogram/reference/test/nav-bar.test.js`
- 修改 `prompts/wechat-miniprogram/prompt-full.md`：只替换 `<!-- slot:T03 ... -->` 这一行

不要修改：`README.md`、`reference/package.json`、`reference/tsconfig.json`、`reference/scripts/`、已有的测试文件和源码、其他插槽。

## 功能要求

1. **布局计算**（写成可单独测试的导出函数 `computeNavLayout()`，组件内调用）：
   - `statusBarHeight` 来自 `wx.getWindowInfo()`；
   - 胶囊信息来自 `wx.getMenuButtonBoundingClientRect()`；
   - 导航内容区高度 = `(胶囊.top - statusBarHeight) * 2 + 胶囊.height`；
   - 右侧避让宽度 = `windowWidth - 胶囊.left`；
   - **兜底**：胶囊接口抛错、返回空值、或各字段为 0 时，内容区高度用 iOS 44px、其他平台 48px（平台来自 `wx.getDeviceInfo().platform`），右侧避让宽度用 `windowWidth` 的合理比例或固定值，并在注释中说明；
   - 结果在模块级缓存，只计算一次（同一设备上不会变化）。
2. **返回逻辑**：`getCurrentPages().length > 1` 时 `wx.navigateBack()`；否则回到首页：属性 `homePath`（默认 `/pages/index/index`），`homeIsTab` 为 true 时用 `wx.switchTab`，否则用 `wx.reLaunch`。没有上一页时，返回图标显示为「首页」图标。
3. **属性**：`title`、`background`（默认白色）、`color`（标题与图标颜色）、`showBack`（默认 true）、`homePath`、`homeIsTab`、`placeholder`（默认 true：在导航栏下方渲染等高占位块，避免页面内容被遮挡）。
4. **事件**：组件挂载后通过 `triggerEvent('layout', { totalHeight })` 告诉页面导航栏总高度（状态栏 + 内容区），方便页面做吸顶等计算。
5. **样式**：固定定位、标题居中且不与胶囊重叠（左右留出对称的避让宽度）、标题过长时省略号；只用 class 选择器，声明 `styleIsolation`；返回按钮可点击区域不小于 88rpx。
6. 组件 json 中声明 `"component": true`。在 `prompt-full.md` 的插槽说明中写明：使用此组件的页面需要在页面 json 中设置 `"navigationStyle": "custom"`。

## 必须覆盖的测试场景（模拟 `wx`、`Component`、`getCurrentPages`）

- 正常胶囊数据（例如 statusBarHeight 47、top 51、height 32、left 281、windowWidth 375）→ 高度与避让宽度计算正确
- 胶囊接口抛错 → iOS 用 44、Android 用 48，不报错
- 胶囊返回各字段为 0 → 走兜底
- 多次调用 `computeNavLayout` 只读取一次系统信息（缓存生效；测试中需要能重置缓存，可导出仅供测试使用的重置函数，并在注释中说明）
- 页面栈长度为 2 → 调用 `navigateBack`；长度为 1 且 `homeIsTab` → 调用 `switchTab`；长度为 1 且非 tab → 调用 `reLaunch`
- 挂载时触发 `layout` 事件且 `totalHeight` 正确
- WXML 中绑定的所有事件处理函数都在 methods 中实现

## 提示词插槽内容

把 `<!-- slot:T03 ... -->` 这一行替换为：

1. 一段「能力：……」说明；
2. 使用示例（页面 json 设置 `navigationStyle` 和 `usingComponents`，wxml 中放置组件）；
3. 四个文件的代码块：JSON 块上方单独一行写 `` `miniprogram/components/nav-bar/index.json` ``，其余三个块首行带路径注释，内容先留空，然后运行 `npm run sync` 填充。

## 验收标准

- `npm run verify` 通过，新测试全部通过。
- 一致性检查显示的代码块数量增加了 4 个。
- PR 描述按 AGENTS.md 模板填写。
