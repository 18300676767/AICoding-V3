"""
AST 解析服务
批量解析项目文件，提取 AST 和代码关系
"""

from pathlib import Path
from typing import Any, Dict, List, Optional

from .base import ASTNode
from .parser_factory import ASTParserFactory
from ...logger import get_logger

logger = get_logger(__name__)


class ASTParserService:
    """AST 解析服务"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        """
        初始化 AST 解析服务
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = workspace_root
    
    def parse_file(self, file_path: Path) -> Optional[Dict[str, Any]]:
        """
        解析单个文件
        
        Args:
            file_path: 文件路径
            
        Returns:
            解析结果，包含 AST 节点和关系
        """
        logger.info("ast.service.parse_file.start", message="开始解析文件", file_path=str(file_path))
        
        if not ASTParserFactory.is_supported(file_path):
            logger.debug("ast.service.unsupported", message="不支持的文件类型", file_path=str(file_path), extension=file_path.suffix)
            return None
        
        parser = ASTParserFactory.get_parser(file_path)
        if not parser:
            logger.warning("ast.service.no_parser", message="未找到解析器", file_path=str(file_path))
            return None
        
        try:
            logger.debug("ast.service.parse_file.parsing", message="正在解析文件 AST", file_path=str(file_path))
            # 解析文件
            root_node = parser.parse_file(file_path)
            if not root_node:
                logger.warning("ast.service.parse_file.no_result", message="解析结果为空", file_path=str(file_path))
                # 即使解析失败，也创建一个基本的文件节点，确保文件能被存储到图数据库
                from .base import ASTNode
                root_node = ASTNode(
                    node_type="File",
                    name=file_path.name,
                    start_line=1,
                    end_line=1,
                    metadata={
                        "file_path": str(file_path),
                        "parse_failed": True,
                    },
                )
                logger.info("ast.service.parse_file.created_empty_node", message="创建空文件节点", file_path=str(file_path))
            
            logger.debug("ast.service.parse_file.extracting", message="正在提取代码关系", file_path=str(file_path))
            # 提取关系
            relationships = parser.extract_relationships(root_node)
            
            # 统计信息
            node_count = self._count_nodes(root_node)
            rel_count = sum(len(rels) for rels in relationships.values())
            
            # 构建结果
            result = {
                "file_path": str(file_path),
                "relative_path": str(file_path.relative_to(self.workspace_root)) if self.workspace_root and self.workspace_root in file_path.parents else str(file_path),
                "ast": root_node.to_dict(),
                "relationships": relationships,
            }
            
            logger.info(
                "ast.service.parse_file.success",
                message="文件解析成功",
                file_path=str(file_path),
                node_count=node_count,
                relationship_count=rel_count,
                relationship_types=list(relationships.keys()),
            )
            return result
            
        except Exception as e:
            logger.error("ast.service.parse_file.error", message="文件解析失败", file_path=str(file_path), error=str(e), exc_info=True)
            return None
    
    def _count_nodes(self, node: ASTNode) -> int:
        """统计 AST 节点数量"""
        count = 1
        for child in node.children:
            count += self._count_nodes(child)
        return count
    
    def parse_files(self, file_paths: List[Path]) -> List[Dict[str, Any]]:
        """
        批量解析文件
        
        Args:
            file_paths: 文件路径列表
            
        Returns:
            解析结果列表
        """
        logger.info("ast.service.parse_files.start", message="开始批量解析文件", total_files=len(file_paths))
        results = []
        
        for idx, file_path in enumerate(file_paths, 1):
            logger.debug("ast.service.parse_files.processing", message="处理文件", index=idx, total=len(file_paths), file_path=str(file_path))
            result = self.parse_file(file_path)
            if result:
                results.append(result)
        
        logger.info(
            "ast.service.parse_files.completed",
            message="批量解析完成",
            total_files=len(file_paths),
            success_count=len(results),
            failed_count=len(file_paths) - len(results),
            success_rate=f"{len(results) / len(file_paths) * 100:.1f}%" if file_paths else "0%",
        )
        return results
    
    def parse_project(self, max_files: Optional[int] = None) -> Dict[str, Any]:
        """
        解析整个项目
        
        Args:
            max_files: 最大解析文件数，None 表示不限制
            
        Returns:
            项目解析结果
        """
        if not self.workspace_root:
            raise ValueError("工作区根目录未设置")
        
        logger.info("ast.service.parse_project.start", message="开始解析项目", workspace_root=str(self.workspace_root), max_files=max_files)
        
        # 收集所有支持的文件
        logger.debug("ast.service.parse_project.scanning", message="正在扫描项目文件", workspace_root=str(self.workspace_root))
        supported_files = []
        for file_path in self.workspace_root.rglob("*"):
            if file_path.is_file() and ASTParserFactory.is_supported(file_path):
                supported_files.append(file_path)
                if max_files and len(supported_files) >= max_files:
                    logger.info("ast.service.parse_project.limit_reached", message="达到最大文件数限制", max_files=max_files)
                    break
        
        logger.info(
            "ast.service.parse_project.scan_completed",
            message="项目文件扫描完成",
            total_files=len(supported_files),
            workspace_root=str(self.workspace_root),
        )
        
        # 批量解析
        results = self.parse_files(supported_files)
        
        # 统计总节点数和关系数
        total_nodes = sum(self._count_nodes_from_dict(r.get("ast", {})) for r in results)
        total_relationships = sum(sum(len(rels) for rels in r.get("relationships", {}).values()) for r in results)
        
        # 汇总结果
        project_result = {
            "workspace_root": str(self.workspace_root),
            "total_files": len(supported_files),
            "parsed_files": len(results),
            "files": results,
        }
        
        logger.info(
            "ast.service.parse_project.completed",
            message="项目解析完成",
            workspace_root=str(self.workspace_root),
            total_files=len(supported_files),
            parsed_files=len(results),
            total_nodes=total_nodes,
            total_relationships=total_relationships,
            success_rate=f"{len(results) / len(supported_files) * 100:.1f}%" if supported_files else "0%",
        )
        return project_result
    
    def _count_nodes_from_dict(self, node_dict: Dict[str, Any]) -> int:
        """从字典统计 AST 节点数量"""
        count = 1
        for child in node_dict.get("children", []):
            count += self._count_nodes_from_dict(child)
        return count

