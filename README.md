# 澄怀阁夜雨 · 文州大学纪事

可在浏览器中游玩的中文视觉小说，包含分支剧情、人物鉴赏、CG、流程图和多槽位存档。

**直接游玩：<https://deliciouskfc.github.io/wenzhou-univ-story/>**

## GitHub Pages

`main` 分支保存项目源代码，`gh-pages` 分支发布 `frontend/` 目录。Pages 使用游戏已有的浏览器离线引擎与完整剧情数据，无需启动 Python 后端。

存档和解锁记录保存在当前浏览器的 localStorage 中。换设备、换浏览器或清除站点数据后，记录不会自动同步。本地 SQLite 存档数据库和 Python 缓存不提交到仓库。

## 本地运行

仅运行浏览器版本：

```sh
python -m http.server 8000 --directory frontend
```

打开 <http://localhost:8000/>。

需要使用原有 FastAPI 后端时：

```sh
python -m pip install fastapi uvicorn
python -m uvicorn backend.server:app --host 127.0.0.1 --port 8000
```

## 更新 Pages

在提交 `frontend/` 的修改到 `main` 后执行：

```sh
git push origin main
git subtree split --prefix frontend -b pages-update
git push origin pages-update:gh-pages
git branch -D pages-update
```

Pages 完成构建后，公开网址自动更新。
