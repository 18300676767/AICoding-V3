"""
关系提取器
从 AST 节点中提取各种代码关系
"""

from typing import Any, Dict, List

from .base import ASTNode

from ...logger import get_logger

logger = get_logger(__name__)


class RelationshipExtractor:
    """关系提取器"""
    
    def extract_all(self, root_node: ASTNode) -> Dict[str, List[Dict[str, Any]]]:
        """
        提取所有关系
        
        Args:
            root_node: 根 AST 节点
            
        Returns:
            关系字典
        """
        relationships = {
            "CONTAINS": [],
            "CALLS": [],
            "DEPENDS_ON": [],
            "ACCESSES": [],
            "EXTENDS": [],
            "IMPLEMENTS": [],
        }
        
        self._extract_contains(root_node, relationships)
        self._extract_calls(root_node, relationships)
        self._extract_depends(root_node, relationships)
        self._extract_accesses(root_node, relationships)
        self._extract_inheritance(root_node, relationships)
        
        return relationships
    
    def _extract_contains(self, node: ASTNode, relationships: Dict[str, List[Dict[str, Any]]]):
        """提取 CONTAINS 关系（包含关系）"""
        for child in node.children:
            relationships["CONTAINS"].append({
                "from": {
                    "type": node.node_type,
                    "name": node.name,
                    "line": node.start_line,
                },
                "to": {
                    "type": child.node_type,
                    "name": child.name,
                    "line": child.start_line,
                },
            })
            self._extract_contains(child, relationships)
    
    def _extract_calls(self, node: ASTNode, relationships: Dict[str, List[Dict[str, Any]]]):
        """提取 CALLS 关系（调用关系）"""
        # 从元数据中提取调用信息
        if "calls" in node.metadata:
            for call_info in node.metadata["calls"]:
                relationships["CALLS"].append({
                    "from": {
                        "type": node.node_type,
                        "name": node.name,
                        "line": node.start_line,
                    },
                    "to": {
                        "type": call_info.get("type", "Function"),
                        "name": call_info.get("name", ""),
                        "line": call_info.get("line", 0),
                    },
                })
        
        for child in node.children:
            self._extract_calls(child, relationships)
    
    def _extract_depends(self, node: ASTNode, relationships: Dict[str, List[Dict[str, Any]]]):
        """提取 DEPENDS_ON 关系（依赖关系）"""
        # 从元数据中提取依赖信息
        if "imports" in node.metadata:
            for import_info in node.metadata["imports"]:
                relationships["DEPENDS_ON"].append({
                    "from": {
                        "type": node.node_type,
                        "name": node.name,
                        "line": node.start_line,
                    },
                    "to": {
                        "type": "Module",
                        "name": import_info.get("name", ""),
                        "line": import_info.get("line", 0),
                    },
                })
        
        for child in node.children:
            self._extract_depends(child, relationships)
    
    def _extract_accesses(self, node: ASTNode, relationships: Dict[str, List[Dict[str, Any]]]):
        """提取 ACCESSES 关系（访问关系）"""
        # 从元数据中提取访问信息
        if "accesses" in node.metadata:
            for access_info in node.metadata["accesses"]:
                relationships["ACCESSES"].append({
                    "from": {
                        "type": node.node_type,
                        "name": node.name,
                        "line": node.start_line,
                    },
                    "to": {
                        "type": access_info.get("type", "Property"),
                        "name": access_info.get("name", ""),
                        "line": access_info.get("line", 0),
                    },
                })
        
        for child in node.children:
            self._extract_accesses(child, relationships)
    
    def _extract_inheritance(self, node: ASTNode, relationships: Dict[str, List[Dict[str, Any]]]):
        """提取继承关系（EXTENDS/IMPLEMENTS）"""
        if node.node_type == "Class" and "bases" in node.metadata:
            for base in node.metadata["bases"]:
                relationships["EXTENDS"].append({
                    "from": {
                        "type": node.node_type,
                        "name": node.name,
                        "line": node.start_line,
                    },
                    "to": {
                        "type": "Class",
                        "name": base,
                        "line": node.start_line,
                    },
                })
        
        for child in node.children:
            self._extract_inheritance(child, relationships)

