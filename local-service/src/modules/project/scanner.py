"""
项目扫描器
扫描项目文件结构，识别项目类型，统计项目信息
"""

import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class ProjectScanner:
    """项目扫描器"""
    
    # 常见的项目配置文件
    CONFIG_FILES = {
        "python": ["requirements.txt", "setup.py", "pyproject.toml", "Pipfile", "poetry.lock"],
        "typescript": ["package.json", "tsconfig.json", "yarn.lock", "pnpm-lock.yaml"],
        "javascript": ["package.json", "package-lock.json", "yarn.lock"],
        "java": ["pom.xml", "build.gradle", "build.gradle.kts"],
        "go": ["go.mod", "go.sum", "Gopkg.toml"],
        "rust": ["Cargo.toml", "Cargo.lock"],
        "csharp": ["*.csproj", "*.sln", "project.json"],
        "php": ["composer.json", "composer.lock"],
    }
    
    # 常见的代码文件扩展名
    CODE_EXTENSIONS = {
        "python": [".py", ".pyw", ".pyx"],
        "typescript": [".ts", ".tsx"],
        "javascript": [".js", ".jsx", ".mjs"],
        "java": [".java"],
        "go": [".go"],
        "rust": [".rs"],
        "csharp": [".cs"],
        "php": [".php"],
    }
    
    # 常见的排除目录
    EXCLUDE_DIRS = {
        ".git",
        ".svn",
        ".hg",
        "node_modules",
        "__pycache__",
        ".pytest_cache",
        ".venv",
        "venv",
        "env",
        ".env",
        "dist",
        "build",
        ".next",
        ".nuxt",
        "target",
        "bin",
        "obj",
        ".idea",
        ".vscode",
        ".vs",
    }
    
    # 常见的排除文件模式
    EXCLUDE_PATTERNS = {
        "*.pyc",
        "*.pyo",
        "*.class",
        "*.jar",
        "*.war",
        "*.ear",
        "*.log",
        "*.tmp",
        "*.cache",
        ".DS_Store",
        "Thumbs.db",
    }
    
    def __init__(self, workspace_root: Optional[Path] = None):
        """
        初始化项目扫描器
        
        Args:
            workspace_root: 工作区根目录，如果为 None 则从配置获取
        """
        self.workspace_root = Path(workspace_root) if workspace_root else Path(config.get_workspace_root())
        if not self.workspace_root.exists():
            raise ValueError(f"工作区根目录不存在: {self.workspace_root}")
    
    def scan(self, max_depth: Optional[int] = None) -> Dict[str, Any]:
        """
        扫描项目
        
        Args:
            max_depth: 最大扫描深度，None 表示不限制
            
        Returns:
            项目信息字典
        """
        logger.info("project.scanner.start", message="开始扫描项目", workspace_root=str(self.workspace_root))
        
        files: List[Dict[str, Any]] = []
        directories: List[str] = []
        file_count_by_type: Dict[str, int] = {}
        total_size = 0
        total_lines = 0
        
        # 遍历文件
        for root, dirs, filenames in os.walk(self.workspace_root):
            # 计算深度
            depth = len(Path(root).relative_to(self.workspace_root).parts)
            if max_depth is not None and depth > max_depth:
                dirs.clear()  # 不继续遍历子目录
                continue
            
            # 过滤排除的目录
            dirs[:] = [d for d in dirs if d not in self.EXCLUDE_DIRS]
            
            # 记录目录
            rel_dir = str(Path(root).relative_to(self.workspace_root))
            if rel_dir != ".":
                directories.append(rel_dir)
            
            # 处理文件
            for filename in filenames:
                file_path = Path(root) / filename
                rel_path = str(file_path.relative_to(self.workspace_root))
                
                # 检查排除模式
                if self._should_exclude(rel_path):
                    continue
                
                try:
                    stat = file_path.stat()
                    file_size = stat.st_size
                    total_size += file_size
                    
                    # 统计文件类型
                    ext = file_path.suffix.lower()
                    file_count_by_type[ext] = file_count_by_type.get(ext, 0) + 1
                    
                    # 统计代码行数（仅代码文件）
                    if self._is_code_file(file_path):
                        try:
                            line_count = self._count_lines(file_path)
                            total_lines += line_count
                        except Exception as e:
                            logger.debug("project.scanner.line_count_error", message="统计行数失败", file_path=rel_path, error=str(e))
                    
                    files.append({
                        "path": rel_path,
                        "size": file_size,
                        "mtime": stat.st_mtime,
                        "extension": ext,
                    })
                except Exception as e:
                    logger.warning("project.scanner.file_error", message="处理文件失败", file_path=rel_path, error=str(e))
        
        # 检测项目类型
        project_types = self._detect_project_types()
        
        # 查找配置文件
        config_files = self._find_config_files()
        
        result = {
            "workspace_root": str(self.workspace_root),
            "file_count": len(files),
            "directory_count": len(directories),
            "total_size": total_size,
            "total_lines": total_lines,
            "file_count_by_type": file_count_by_type,
            "project_types": project_types,
            "config_files": config_files,
            "files": files[:1000],  # 限制文件列表大小，避免响应过大
            "directories": directories,
        }
        
        logger.info(
            "project.scanner.completed",
            message="项目扫描完成",
            file_count=len(files),
            directory_count=len(directories),
            project_types=project_types,
        )
        
        return result
    
    def _should_exclude(self, file_path: str) -> bool:
        """检查文件是否应该被排除"""
        from fnmatch import fnmatch
        
        # 检查路径中是否包含排除的目录
        path_parts = Path(file_path).parts
        if any(part in self.EXCLUDE_DIRS for part in path_parts):
            return True
        
        # 检查文件模式
        filename = Path(file_path).name
        if any(fnmatch(filename, pattern) for pattern in self.EXCLUDE_PATTERNS):
            return True
        
        return False
    
    def _is_code_file(self, file_path: Path) -> bool:
        """检查是否是代码文件"""
        ext = file_path.suffix.lower()
        # 检查所有支持的语言的扩展名
        all_extensions = set()
        for exts in self.CODE_EXTENSIONS.values():
            all_extensions.update(exts)
        return ext in all_extensions
    
    def _count_lines(self, file_path: Path) -> int:
        """统计文件行数"""
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                return sum(1 for _ in f)
        except Exception:
            return 0
    
    def _detect_project_types(self) -> List[str]:
        """检测项目类型"""
        detected_types: Set[str] = set()
        
        # 检查配置文件
        for lang, configs in self.CONFIG_FILES.items():
            for config_file in configs:
                config_path = self.workspace_root / config_file
                if config_path.exists():
                    detected_types.add(lang)
                    break
        
        # 检查代码文件
        for lang, exts in self.CODE_EXTENSIONS.items():
            if lang in detected_types:
                continue
            for ext in exts:
                # 检查是否有该扩展名的文件
                if any(f.suffix.lower() == ext for f in self.workspace_root.rglob(f"*{ext}") if f.is_file()):
                    detected_types.add(lang)
                    break
        
        return sorted(detected_types)
    
    def _find_config_files(self) -> List[Dict[str, str]]:
        """查找配置文件"""
        config_files = []
        
        for lang, configs in self.CONFIG_FILES.items():
            for config_file in configs:
                config_path = self.workspace_root / config_file
                if config_path.exists():
                    config_files.append({
                        "type": lang,
                        "path": config_file,
                        "full_path": str(config_path),
                    })
        
        return config_files

