"""
工作区上下文采集
"""

from pathlib import Path
from typing import Any, Dict, List, Optional

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class WorkspaceContext:
    """工作区上下文"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        self.workspace_root = workspace_root or config.get_workspace_root()
    
    async def collect(self) -> Dict[str, Any]:
        """
        采集工作区上下文
        
        Returns:
            工作区上下文信息
        """
        context = {
            "workspace_root": str(self.workspace_root),
            "project_structure": await self._get_project_structure(),
            "config_files": await self._find_config_files(),
            "dependencies": await self._get_dependencies(),
        }
        
        logger.info("context.workspace.collected", message="工作区上下文已采集", workspace_root=str(self.workspace_root))
        return context
    
    async def _get_project_structure(self) -> Dict[str, Any]:
        """获取项目结构"""
        structure = {
            "directories": [],
            "files": [],
        }
        
        try:
            for item in self.workspace_root.iterdir():
                if item.is_dir():
                    structure["directories"].append(item.name)
                elif item.is_file():
                    structure["files"].append(item.name)
        except Exception as e:
            logger.warning("context.workspace.structure_error", message="获取项目结构失败", error=str(e))
        
        return structure
    
    async def _find_config_files(self) -> List[Dict[str, Any]]:
        """查找配置文件"""
        config_files = []
        config_patterns = [
            "package.json",
            "requirements.txt",
            "pyproject.toml",
            "go.mod",
            "Cargo.toml",
            ".gitignore",
            "README.md",
        ]
        
        for pattern in config_patterns:
            file_path = self.workspace_root / pattern
            if file_path.exists() and file_path.is_file():
                try:
                    stat = file_path.stat()
                    config_files.append({
                        "path": pattern,
                        "size": stat.st_size,
                        "mtime": stat.st_mtime,
                    })
                except Exception:
                    pass
        
        return config_files
    
    async def _get_dependencies(self) -> Dict[str, Any]:
        """获取依赖信息"""
        dependencies = {}
        
        # Python 依赖
        requirements_file = self.workspace_root / "requirements.txt"
        if requirements_file.exists():
            try:
                with open(requirements_file, "r", encoding="utf-8") as f:
                    deps = [line.strip() for line in f if line.strip() and not line.startswith("#")]
                dependencies["python"] = deps
            except Exception:
                pass
        
        # Node.js 依赖
        package_json = self.workspace_root / "package.json"
        if package_json.exists():
            try:
                import json
                with open(package_json, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    deps = {}
                    if "dependencies" in data:
                        deps.update(data["dependencies"])
                    if "devDependencies" in data:
                        deps.update(data["devDependencies"])
                    dependencies["nodejs"] = deps
            except Exception:
                pass
        
        return dependencies

