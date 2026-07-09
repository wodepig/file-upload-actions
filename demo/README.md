# Demo Workflows

这里放了两个最小可运行的 GitHub Actions workflow 示例：

- `file-release.yml`: 普通文件项目发布。
- `electron-release.yml`: Electron 项目发布，并自动发现 `latest.yml` 和 `.blockmap`。
- `nuxt4-file-release.yml`: Nuxt 4 项目构建后，以普通 `file` 类型发布 `.output`。

## 使用方式

把需要的示例复制到业务仓库：

```text
.github/workflows/file-release.yml
.github/workflows/electron-release.yml
.github/workflows/nuxt4-file-release.yml
```

然后在仓库 Settings 中配置：

```text
Variables:
  CI_API_BASE_URL=https://your-domain

Secrets:
  CI_API_TOKEN=ci_xxx
```

示例固定使用你的 Action 仓库：

```yaml
uses: wodepig/file-upload-actions@latest
```

如果要在本仓库开发调试未发布版本，可以临时改成：

```yaml
uses: ./
```
