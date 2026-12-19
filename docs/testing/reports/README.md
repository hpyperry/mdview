# 手工验收报告（可选）

模块级自动回归在 `tests/features/` 与 `tests/fixtures/`，日常功能改动以 `node tests/run-feature.mjs <module>` 和 `bash tests/run-all.sh` 为准。

本目录只放**需要人工视觉/交互验收**的报告：浏览器可见改动、真实设备/旧内核验证、发布前人工复核。报告按日期命名并在此登记；截图放 `docs/testing/evidence/<YYYY-MM-DD>/`。纯自动可覆盖的改动不需要新建日期报告，只需更新 `tests/fixtures/<module>/README.md` 与对应的 `tests/features/<module>.test.mjs`。

| 日期 | 主题 | 报告 | 夹具/模块 |
|---|---|---|---|
