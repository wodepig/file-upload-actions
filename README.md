# CI/CD File Upload Action

把调用方传入的目录压缩成 zip，然后按 `ci-cd-api.md` 的 `prepare -> upload -> complete` 流程创建并发布版本。支持两种类型：

- `file`：普通文件项目，一次发布一个 zip。
- `electron`：Electron 应用，默认把 zip 作为 `full` 包上传，也可以额外登记 `delta`、`blockmap`、`metadata` 等文件。

## 使用示例

```yaml
name: Publish artifact

on:
  workflow_dispatch:

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: ./
        with:
          api_base_url: https://your-domain
          api_token: ${{ secrets.CI_API_TOKEN }}
          type: file
          slug: resource-pack
          source_dir: dist/resources
          version: 2026.07.09
          channel: stable
          environment: prod
          publish: true
```

Electron 示例：

```yaml
- uses: ./
  with:
    api_base_url: https://your-domain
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
    electron_auto_detect_files: true
    publish: true
```

显式传入 Electron 差分或元数据文件：

```yaml
- uses: ./
  with:
    type: electron
    electron_extra_files: |
      [
        {"path":"dist/app-1.2.3.exe.blockmap","platform":"win32","arch":"x64","packageType":"blockmap"},
        {"path":"dist/latest.yml","platform":"win32","arch":"x64","packageType":"metadata"}
      ]
```

## 开发

```bash
npm install
npm run build
```

发布这个 Action 仓库时需要提交 `dist/`，因为 `action.yml` 的入口是 `dist/index.js`。
