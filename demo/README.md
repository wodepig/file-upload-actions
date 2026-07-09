# Demo Workflows

这里放了两个最小可运行的 GitHub Actions workflow 示例：

- `file-release.yml`: 普通文件项目发布。
- `electron-release.yml`: Electron 项目发布，并自动发现 `latest.yml` 和 `.blockmap`。

## 使用方式

把需要的示例复制到你的仓库：

```text
.github/workflows/file-release.yml
.github/workflows/electron-release.yml
```

然后在仓库 Settings 中配置：

```text
Variables:
  CI_API_BASE_URL=https://your-domain

Secrets:
  CI_API_TOKEN=ci_xxx
```

如果这些 workflow 放在当前 Action 仓库里运行，`uses: ./` 可以直接使用。如果放到业务仓库里，需要改成你的 Action 地址，例如：

```yaml
uses: your-org/file-upload-actions@v1
```
