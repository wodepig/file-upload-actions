# CI/CD File Upload Action

一个用于调用 CI/CD 发布接口的 GitHub Action。调用方传入一个目录，本 Action 会把目录压缩成 zip，然后按 `ci-cd-api.md` 的流程执行：

```text
prepare -> upload -> complete
```

支持两种发布类型：

- `file`: 普通文件项目，一次发布一个 zip。
- `electron`: Electron 应用，默认把 zip 作为 `full` 包上传，也支持额外登记 `delta`、`blockmap`、`metadata` 文件。

## 快速使用

在业务仓库 workflow 中引用：

```yaml
- uses: wodepig/file-upload-actions@latest
  with:
    api_base_url: ${{ vars.CI_API_BASE_URL }}
    api_token: ${{ secrets.CI_API_TOKEN }}
    type: file
    slug: resource-pack
    source_dir: dist/resources
    version: 1.0.0
    channel: stable
    environment: prod
    publish: true
```

需要在业务仓库 Settings 中配置：

```text
Variables:
  CI_API_BASE_URL=https://your-domain

Secrets:
  CI_API_TOKEN=ci_xxx
```

## File 示例

```yaml
name: Publish File

on:
  workflow_dispatch:
    inputs:
      version:
        description: "Release version"
        required: false
        default: "0.0.1"

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: wodepig/file-upload-actions@latest
        with:
          api_base_url: ${{ vars.CI_API_BASE_URL }}
          api_token: ${{ secrets.CI_API_TOKEN }}
          type: file
          slug: resource-pack
          source_dir: dist/resources
          version: ${{ inputs.version }}
          channel: stable
          environment: prod
          publish: true
```

完整示例见 [demo/file-release.yml](demo/file-release.yml)。

## Electron 示例

```yaml
- uses: wodepig/file-upload-actions@latest
  with:
    api_base_url: ${{ vars.CI_API_BASE_URL }}
    api_token: ${{ secrets.CI_API_TOKEN }}
    type: electron
    slug: my-app
    source_dir: dist/win-unpacked
    version: 1.2.3
    build_number: ${{ github.run_number }}
    channel: latest
    platform: win32
    arch: x64
    package_type: full
    targets: '[{"platform":"win32","arch":"x64"}]'
    electron_auto_detect_files: true
    publish: true
```

显式传入 Electron 差分或元数据文件：

```yaml
electron_extra_files: |
  [
    {"path":"dist/app-1.2.3.exe.blockmap","platform":"win32","arch":"x64","packageType":"blockmap"},
    {"path":"dist/latest.yml","platform":"win32","arch":"x64","packageType":"metadata"}
  ]
```

完整示例见 [demo/electron-release.yml](demo/electron-release.yml)。

## Nuxt 4 File 示例

Nuxt 4 构建后通常发布 `.output` 目录：

```yaml
- name: Setup Node.js
  uses: actions/setup-node@v4
  with:
    node-version: 22
    cache: pnpm

- name: Enable pnpm
  run: corepack enable pnpm

- name: Install dependencies
  run: pnpm install --frozen-lockfile

- name: Build Nuxt 4
  run: pnpm build

- name: Publish Nuxt 4 build output
  uses: wodepig/file-upload-actions@latest
  with:
    api_base_url: ${{ vars.CI_API_BASE_URL }}
    api_token: ${{ secrets.CI_API_TOKEN }}
    type: file
    slug: nuxt4-app
    source_dir: .output
    version: ${{ inputs.version }}
    channel: stable
    environment: prod
    publish: true
```

完整示例见 [demo/nuxt4-file-release.yml](demo/nuxt4-file-release.yml)。

## 主要输入

| 输入 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `api_base_url` | 是 |  | CI/CD API Base URL |
| `api_token` | 是 |  | CI API Token，建议使用 `secrets.CI_API_TOKEN` |
| `type` | 是 | `file` | 发布类型：`file` 或 `electron` |
| `slug` | 是 |  | file 项目 slug 或 Electron app slug |
| `source_dir` | 是 |  | 需要压缩并上传的目录 |
| `version` | 否 |  | 发布版本；为空时由服务端自动递增 |
| `channel` | 否 |  | 发布通道；为空时使用服务端默认值 |
| `publish` | 否 | `true` | complete 后是否发布 |
| `release_notes` | 否 |  | 发布说明 |
| `storage_config_id` | 否 |  | 指定存储配置 ID |
| `output_dir` | 否 | `.tmp/releases` | 本地生成 zip 的目录 |
| `file_name` | 否 |  | 生成的 zip 文件名 |

## File 专用输入

| 输入 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `environment` | 否 | `prod` | 环境 |
| `visibility` | 否 | `signed` | 下载可见性：`signed` 或 `public` |

## Electron 专用输入

| 输入 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `build_number` | 否 |  | 构建号 |
| `force_update` | 否 | `false` | 是否强制更新 |
| `platform` | 否 | `win32` | 平台 |
| `arch` | 否 | `x64` | 架构 |
| `package_type` | 否 | `full` | zip 包类型：`full`、`delta`、`blockmap`、`metadata` |
| `targets` | 否 |  | 发布目标 JSON 数组 |
| `electron_auto_detect_files` | 否 | `false` | 自动扫描 `.blockmap`、`latest*.yml`、`*delta*` 等文件 |
| `electron_extra_files` | 否 |  | 额外 Electron 文件 JSON 数组或换行列表 |

## 输出

| 输出 | 说明 |
| --- | --- |
| `version_id` | 创建或复用的版本 ID |
| `version` | 服务端返回的版本号 |
| `artifact_path` | 本地生成的 zip 路径 |
| `published` | 服务端是否返回 published 对象 |

## Demo

`demo` 目录提供了可复制到业务仓库的最小 workflow：

- [demo/file-release.yml](demo/file-release.yml)
- [demo/electron-release.yml](demo/electron-release.yml)
- [demo/nuxt4-file-release.yml](demo/nuxt4-file-release.yml)

复制到业务仓库：

```text
.github/workflows/file-release.yml
.github/workflows/electron-release.yml
.github/workflows/nuxt4-file-release.yml
```

## 本地测试

项目内置本地测试工具，可以读取 `.env` 并模拟线上调用链路。

先安装并构建：

```bash
pnpm install
pnpm build
```

编辑 [.env](.env) 或参考 [.env.example](.env.example)，然后运行：

```bash
pnpm test:local
pnpm test:local -- --type electron
```

默认会启动内置 mock CI/CD API。要调用真实测试环境：

```dotenv
LOCAL_TEST_USE_MOCK_SERVER=false
LOCAL_TEST_API_BASE_URL=https://your-domain
LOCAL_TEST_API_TOKEN=ci_xxx
```

更多说明见 [LOCAL_TEST.md](LOCAL_TEST.md)。

## 开发

```bash
pnpm install
pnpm check
pnpm build
```

`action.yml` 的入口是 `dist/index.js`，发布 Action 仓库时需要提交 `dist/`。
