# Windows Event Analyzer

一个用于 Windows 事件日志（EVTX）取证分析的桌面应用，基于 Tauri + React 构建。聚焦登录行为、服务与任务、进程与 PowerShell、网络共享等常见安全场景，支持千级到万级事件的快速搜索、筛选、时间线分析与导出。

作者：yiyi

## 主要特性

- 事件列表视图：高性能分页、列排序、书签与事件高亮
- 时间线分析：自动聚合为小时/天级桶，快速定位攻击窗口
- 可视化筛选器（Search Builder）：逐列筛选，支持“完全匹配”开关
- 高级搜索语法：`field:value` 与 `field:=value`（完全匹配），多词按 AND 组合
- 事件数据列：直接预览事件中包含的 `EventData/UserData` 键值
- 事件目录（速查）：内置登录、系统、命令、网络四大类，以及 CTF 实战重点与 Logon Type 参考
- 数据导出：CSV / JSON 一键导出当前筛选结果
- 本地离线：所有分析在本地完成，无隐私泄露风险

## 技术架构

- 前端：React 19 + Vite 7 + Tailwind（样式类）
- 后端：Rust（Tauri 2），使用 `evtx` crate 解析 EVTX
- 进程间通信：Tauri `invoke` 命令

关键文件：

- 前端主界面：[App.tsx](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src/App.tsx)
- 事件目录（速查）：[EventCatalog.tsx](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src/components/EventCatalog.tsx)
- EVTX 解析与事件建模：[parser.rs](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src-tauri/src/parser.rs)
- 搜索与导出引擎：[search.rs](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src-tauri/src/search.rs)
- Tauri 配置：[tauri.conf.json](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src-tauri/tauri.conf.json)
- 事件 ID 数据集：[eventIds.json](file:///c:/Users/31702/Desktop/rust/windows-event-analyzer-rs/src/data/eventIds.json)

## 快速开始

### 环境准备

- 安装 Node.js（建议 LTS）与 npm
- 安装 Rust 工具链（`rustup`）
- 安装 Tauri CLI：

```bash
npm i -D @tauri-apps/cli
```

### 开发模式

```bash
npm run tauri dev
```

启动后，点击侧边栏的“文件来源”，选择 `.evtx` 文件即可开始分析。

### 构建安装包

```bash
npm run tauri build
```

如果遇到 Bundle Identifier 校验错误，请确保 `src-tauri/tauri.conf.json` 的 `identifier` 不包含下划线，目前已设置为 `com.yiyi.windows-event-analyzer`。

## 使用说明

### 列说明

- 事件 ID、时间、来源（Provider）、IP、描述、事件数据、用户、计算机
- 点击列头可排序；点击过滤图标打开筛选弹窗
- 事件行可添加书签与高亮（基于事件 ID 的颜色标记）

### 时间线

- 自动按时间范围使用小时/天粒度聚合
- 点击时间桶可快速设置日期范围并触发筛选

### 可视化筛选（Search Builder）

- 在每列的筛选弹窗中输入关键词并应用
- 勾选“完全匹配 (Exact Match)”时，值会自动以 `=` 前缀传递（例如 `user:=administrator`）

### 高级搜索语法

- 格式：`field:value`，多个词之间为 AND 关系
- 完全匹配：`field:=value`
- 可用字段：
  - `id`/`eventid`：事件 ID（支持部分匹配）
  - `user`/`username`：用户名（索引加速）
  - `ip`：源 IP（索引加速）
  - `computer`：计算机名（索引加速）
  - `provider`/`source`：事件来源（日志名称）
  - `description`/`desc`：事件描述
  - `data`/`content`：事件数据中的任意值（对每条事件线性扫描）

示例：

```text
id:=4624 user:=administrator ip:192.168.1.
```

### 事件目录（速查）

- 打开方式：主界面 Search Builder 区域右上角“查阅 ID 表”
- 内容：
  - 分类：登录与账户、系统与服务、计划任务与命令、网络与远程
  - CTF 实战重点：高频必考事件（如 4624/4625/4688/7045/5140/1149）
  - Logon Type 参考：2/3/4/5/7/10/11 的含义与常见来源进程
- 支持搜索事件 ID、名称或描述；点击事件可直接把该 ID 加入筛选

## 数据导出

- 导出按钮位于 Search Builder 下方
- 支持格式：`CSV` / `JSON`
- 导出范围：当前筛选条件下的全部结果（含排序）

CSV 列：`Event ID, Time, Provider, Level, Computer, User, Description, Data`

## 图标生成

- 将图片放在 `src-tauri/icons/` 目录，例如 `微信图片_20250306163754.jpg`
- 生成命令（已内置 npm script）：

```bash
npm run icons -- "src-tauri/icons/微信图片_20250306163754.jpg"

# 或直接：
npx tauri icon "src-tauri/icons/微信图片_20250306163754.jpg"
```

生成文件会覆盖 `src-tauri/icons/` 下的 `icon.ico`、`icon.icns`、PNG 以及 Windows 商店/移动端图标集合。

## 常见问题

- 构建时报 `identifier` 非法：请检查 `src-tauri/tauri.conf.json` 中的 `identifier`，只能包含字母/数字/横杠/点
- 无法导出 CSV/JSON：请确认已选择日志文件并且有筛选结果；保存对话框需要正确选择目标目录
- 事件数据列为空：请确保后端已正确解析 `EventData/UserData`（已在 `parser.rs` 中实现）

## 许可证

本项目用于学习与研究目的。作者：yiyi。
