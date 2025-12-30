"""
项目信息汇总器
汇总项目信息，生成项目概要
"""

from pathlib import Path
from typing import Any, Dict, List, Optional

from .detector import ProjectDetector
from .scanner import ProjectScanner
from ...logger import get_logger

logger = get_logger(__name__)


class ProjectSummarizer:
    """项目信息汇总器"""
    
    def __init__(self, workspace_root: Path):
        """
        初始化项目信息汇总器
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = Path(workspace_root)
        self.scanner = ProjectScanner(workspace_root)
        self.detector = ProjectDetector(workspace_root)
    
    def summarize(self, max_depth: Optional[int] = None) -> Dict[str, Any]:
        """
        汇总项目信息
        
        Args:
            max_depth: 最大扫描深度
            
        Returns:
            项目汇总信息
        """
        logger.info("project.summarizer.start", message="开始汇总项目信息", workspace_root=str(self.workspace_root))
        
        # 扫描项目
        scan_result = self.scanner.scan(max_depth=max_depth)
        
        # 检测项目类型
        detection_result = self.detector.detect()
        
        # 汇总信息
        summary = {
            "project_id": self._generate_project_id(),
            "workspace_root": str(self.workspace_root),
            "project_type": detection_result.get("primary_type"),
            "tech_stack": detection_result.get("tech_stack", []),
            "dependencies": detection_result.get("dependencies", []),
            "statistics": {
                "file_count": scan_result.get("file_count", 0),
                "directory_count": scan_result.get("directory_count", 0),
                "total_size": scan_result.get("total_size", 0),
                "total_lines": scan_result.get("total_lines", 0),
                "file_count_by_type": scan_result.get("file_count_by_type", {}),
            },
            "config_files": scan_result.get("config_files", []),
            "structure": {
                "directories": scan_result.get("directories", [])[:100],  # 限制数量
            },
        }
        
        logger.info(
            "project.summarizer.completed",
            message="项目信息汇总完成",
            project_type=summary.get("project_type"),
            file_count=summary["statistics"]["file_count"],
        )
        
        return summary
    
    def _generate_project_id(self) -> str:
        """生成项目 ID（基于工作区路径）"""
        import hashlib
        
        path_str = str(self.workspace_root.resolve())
        return hashlib.md5(path_str.encode()).hexdigest()[:16]

