"""
基础解析器接口
定义统一的 AST 解析器接口
"""

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict, List, Optional


class ASTNode:
    """AST 节点"""
    
    def __init__(
        self,
        node_type: str,
        name: str,
        start_line: int,
        end_line: int,
        start_col: int = 0,
        end_col: int = 0,
        parent: Optional["ASTNode"] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ):
        self.node_type = node_type  # 节点类型（Class, Function, etc.）
        self.name = name
        self.start_line = start_line
        self.end_line = end_line
        self.start_col = start_col
        self.end_col = end_col
        self.parent = parent
        self.metadata = metadata or {}
        self.children: List["ASTNode"] = []
    
    def add_child(self, child: "ASTNode"):
        """添加子节点"""
        child.parent = self
        self.children.append(child)
    
    def to_dict(self) -> Dict[str, Any]:
        """转换为字典"""
        return {
            "node_type": self.node_type,
            "name": self.name,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "start_col": self.start_col,
            "end_col": self.end_col,
            "metadata": self.metadata,
            "children": [child.to_dict() for child in self.children],
        }
    
    def get_code_content(self) -> Optional[str]:
        """
        获取代码块内容（如果已存储）
        
        Returns:
            代码块内容，如果未存储则返回 None
        """
        return self.metadata.get("code_content")
    
    def set_code_content(self, content: str):
        """
        设置代码块内容
        
        Args:
            content: 代码块内容
        """
        if "code_content" not in self.metadata:
            self.metadata["code_content"] = content


class BaseASTParser(ABC):
    """基础 AST 解析器接口"""
    
    @abstractmethod
    def parse_file(self, file_path: Path) -> Optional[ASTNode]:
        """
        解析文件
        
        Args:
            file_path: 文件路径
            
        Returns:
            根 AST 节点，如果解析失败返回 None
        """
        pass
    
    @abstractmethod
    def parse_content(self, content: str, file_path: Optional[Path] = None) -> Optional[ASTNode]:
        """
        解析代码内容
        
        Args:
            content: 代码内容
            file_path: 文件路径（可选）
            
        Returns:
            根 AST 节点，如果解析失败返回 None
        """
        pass
    
    @abstractmethod
    def extract_relationships(self, root_node: ASTNode) -> Dict[str, List[Dict[str, Any]]]:
        """
        提取代码关系
        
        Args:
            root_node: 根 AST 节点
            
        Returns:
            关系字典，包含 CALLS, DEPENDS_ON, CONTAINS 等
        """
        pass

