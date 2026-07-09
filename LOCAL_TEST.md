# Local Test Tool

Use `.env` to edit local test parameters, then run the real Action entrypoint against either the built-in mock API or a real test API.

## Quick Start

Build the Action:

```bash
npm run build
```

Edit local parameters:

```bash
.env
```

Run the local test:

```bash
npm run test:local
```

Run as Electron:

```bash
npm run test:local -- --type electron
```

Command line options override matching `.env` values.

## Important `.env` Values

```dotenv
LOCAL_TEST_USE_MOCK_SERVER=true
LOCAL_TEST_TYPE=file
LOCAL_TEST_SLUG=local-file-project
LOCAL_TEST_SOURCE_DIR=
LOCAL_TEST_VERSION=1.2.3
LOCAL_TEST_CHANNEL=stable
LOCAL_TEST_PUBLISH=true
```

When `LOCAL_TEST_SOURCE_DIR` is empty, the runner creates a sample source directory automatically.

For Electron tests:

```dotenv
LOCAL_TEST_TYPE=electron
LOCAL_TEST_SLUG=local-electron-app
LOCAL_TEST_CHANNEL=latest
LOCAL_TEST_PLATFORM=win32
LOCAL_TEST_ARCH=x64
LOCAL_TEST_PACKAGE_TYPE=full
LOCAL_TEST_ELECTRON_AUTO_DETECT_FILES=true
```

## Real API Mode

Set these values in `.env`:

```dotenv
LOCAL_TEST_USE_MOCK_SERVER=false
LOCAL_TEST_API_BASE_URL=https://your-domain
LOCAL_TEST_API_TOKEN=your-ci-token
```

Then run:

```bash
npm run test:local
```

## CLI Examples

```bash
npm run test:local -- --type file --source-dir ./dist/resources --slug resource-pack
npm run test:local -- --type electron --source-dir ./dist/win-unpacked --slug my-app --channel latest
npm run test:local -- --real-api
npm run test:local -- --help
```

## Mock API Only

Start the mock API without running the Action:

```bash
node scripts/mock-ci-server.mjs
```

Default token:

```text
local-token
```
