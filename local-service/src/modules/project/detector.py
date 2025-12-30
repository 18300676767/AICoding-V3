"""
项目类型检测器
根据项目特征识别项目类型和技术栈
"""

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from ...logger import get_logger

logger = get_logger(__name__)


class ProjectDetector:
    """项目类型检测器"""
    
    def __init__(self, workspace_root: Path):
        """
        初始化项目类型检测器
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = Path(workspace_root)
    
    def detect(self) -> Dict[str, Any]:
        """
        检测项目类型和技术栈
        
        Returns:
            项目类型和技术栈信息
        """
        project_type = self._detect_primary_type()
        tech_stack = self._detect_tech_stack()
        dependencies = self._extract_dependencies()
        
        return {
            "primary_type": project_type,
            "tech_stack": tech_stack,
            "dependencies": dependencies,
        }
    
    def _detect_primary_type(self) -> Optional[str]:
        """检测主要项目类型"""
        # 优先级：配置文件 > 代码文件数量
        
        # 检查配置文件
        config_priority = {
            "python": ["pyproject.toml", "setup.py", "requirements.txt"],
            "typescript": ["tsconfig.json", "package.json"],
            "javascript": ["package.json"],
            "java": ["pom.xml", "build.gradle"],
            "go": ["go.mod"],
            "rust": ["Cargo.toml"],
        }
        
        for lang, configs in config_priority.items():
            for config in configs:
                if (self.workspace_root / config).exists():
                    return lang
        
        # 如果没有配置文件，根据代码文件数量判断
        file_counts: Dict[str, int] = {}
        extensions = {
            "python": [".py"],
            "typescript": [".ts", ".tsx"],
            "javascript": [".js", ".jsx"],
            "java": [".java"],
            "go": [".go"],
            "rust": [".rs"],
        }
        
        for lang, exts in extensions.items():
            count = sum(
                1 for f in self.workspace_root.rglob("*")
                if f.is_file() and f.suffix.lower() in exts
            )
            if count > 0:
                file_counts[lang] = count
        
        if file_counts:
            return max(file_counts, key=file_counts.get)
        
        return None
    
    def _detect_tech_stack(self) -> List[str]:
        """检测技术栈"""
        tech_stack: Set[str] = set()
        
        # Python
        if (self.workspace_root / "requirements.txt").exists():
            tech_stack.add("Python")
            # 检查常见框架
            try:
                with open(self.workspace_root / "requirements.txt", "r", encoding="utf-8") as f:
                    content = f.read().lower()
                    if "django" in content:
                        tech_stack.add("Django")
                    if "flask" in content:
                        tech_stack.add("Flask")
                    if "fastapi" in content:
                        tech_stack.add("FastAPI")
                    if "pytest" in content:
                        tech_stack.add("pytest")
            except Exception:
                pass
        
        if (self.workspace_root / "pyproject.toml").exists():
            tech_stack.add("Python")
        
        # Node.js / TypeScript
        if (self.workspace_root / "package.json").exists():
            try:
                with open(self.workspace_root / "package.json", "r", encoding="utf-8") as f:
                    pkg = json.load(f)
                    tech_stack.add("Node.js")
                    
                    # 检查框架
                    deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
                    if "react" in deps:
                        tech_stack.add("React")
                    if "vue" in deps:
                        tech_stack.add("Vue")
                    if "angular" in deps:
                        tech_stack.add("Angular")
                    if "express" in deps:
                        tech_stack.add("Express")
                    if "next" in deps:
                        tech_stack.add("Next.js")
                    if "typescript" in deps:
                        tech_stack.add("TypeScript")
            except Exception:
                pass
        
        # Java
        if (self.workspace_root / "pom.xml").exists():
            tech_stack.add("Java")
            tech_stack.add("Maven")
        if (self.workspace_root / "build.gradle").exists():
            tech_stack.add("Java")
            tech_stack.add("Gradle")
        
        # Go
        if (self.workspace_root / "go.mod").exists():
            tech_stack.add("Go")
        
        # Rust
        if (self.workspace_root / "Cargo.toml").exists():
            tech_stack.add("Rust")
        
        return sorted(tech_stack)
    
    def _extract_dependencies(self) -> List[str]:
        """提取依赖列表"""
        dependencies: Set[str] = []
        
        # Python requirements.txt
        req_file = self.workspace_root / "requirements.txt"
        if req_file.exists():
            try:
                with open(req_file, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#"):
                            # 提取包名（去除版本号）
                            pkg = re.split(r"[>=<]", line)[0].strip()
                            if pkg:
                                dependencies.append(pkg)
            except Exception:
                pass
        
        # Node.js package.json
        pkg_file = self.workspace_root / "package.json"
        if pkg_file.exists():
            try:
                with open(pkg_file, "r", encoding="utf-8") as f:
                    pkg = json.load(f)
                    deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
                    dependencies.extend(deps.keys())
            except Exception:
                pass
        
        # Go go.mod
        go_mod_file = self.workspace_root / "go.mod"
        if go_mod_file.exists():
            try:
                with open(go_mod_file, "r", encoding="utf-8") as f:
                    for line in f:
                        if line.startswith("require"):
                            # 提取模块名
                            parts = line.split()
                            if len(parts) >= 2:
                                dependencies.append(parts[1])
            except Exception:
                pass
        
        return sorted(set(dependencies))

