"""
Python AST 解析器
使用 Python 标准库 ast 模块
"""

import ast
from pathlib import Path
from typing import Any, Dict, List, Optional

from .base import ASTNode, BaseASTParser

from ...logger import get_logger

logger = get_logger(__name__)


class PythonASTParser(BaseASTParser):
    """Python AST 解析器"""
    
    def parse_file(self, file_path: Path) -> Optional[ASTNode]:
        """解析文件"""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
            return self.parse_content(content, file_path)
        except Exception as e:
            logger.error("ast.parser.python.file_error", message="解析文件失败", file_path=str(file_path), error=str(e))
            return None
    
    def parse_content(self, content: str, file_path: Optional[Path] = None) -> Optional[ASTNode]:
        """解析代码内容"""
        try:
            # 处理空文件：即使文件为空，也要创建文件节点
            content = content.strip()
            if not content:
                # 空文件：创建一个基本的 Module 节点
                logger.debug("ast.parser.python.empty_file", message="文件为空，创建空文件节点", file_path=str(file_path) if file_path else "<string>")
                root_node = ASTNode(
                    node_type="Module",
                    name=file_path.name if file_path else "<string>",
                    start_line=1,
                    end_line=1,
                    metadata={
                        "file_path": str(file_path) if file_path else None,
                        "is_empty": True,
                    },
                )
                return root_node
            
            tree = ast.parse(content, filename=str(file_path) if file_path else "<string>")
            
            # 创建根节点
            root_node = ASTNode(
                node_type="Module",
                name=file_path.name if file_path else "<string>",
                start_line=1,
                end_line=len(content.splitlines()) if content else 1,
                metadata={"file_path": str(file_path) if file_path else None},
            )
            
            # 遍历 AST
            self._visit_node(tree, root_node, content)
            
            return root_node
        except SyntaxError as e:
            logger.error("ast.parser.python.syntax_error", message="语法错误", file_path=str(file_path) if file_path else "<string>", error=str(e), line=e.lineno)
            # 即使有语法错误，也创建一个文件节点（标记为有错误）
            root_node = ASTNode(
                node_type="Module",
                name=file_path.name if file_path else "<string>",
                start_line=1,
                end_line=1,
                metadata={
                    "file_path": str(file_path) if file_path else None,
                    "has_syntax_error": True,
                    "error_line": e.lineno,
                    "error_message": str(e),
                },
            )
            return root_node
        except Exception as e:
            logger.error("ast.parser.python.parse_error", message="解析失败", file_path=str(file_path) if file_path else "<string>", error=str(e))
            # 即使解析失败，也创建一个文件节点（标记为有错误）
            root_node = ASTNode(
                node_type="Module",
                name=file_path.name if file_path else "<string>",
                start_line=1,
                end_line=1,
                metadata={
                    "file_path": str(file_path) if file_path else None,
                    "has_parse_error": True,
                    "error_message": str(e),
                },
            )
            return root_node
    
    def _visit_node(self, node: ast.AST, parent: ASTNode, content: str):
        """访问 AST 节点"""
        if isinstance(node, ast.ClassDef):
            # 提取类代码块内容
            class_code_content = None
            try:
                # Python 3.8+ 支持 ast.get_source_segment
                if hasattr(ast, "get_source_segment"):
                    class_code_content = ast.get_source_segment(content, node)
                else:
                    # Python < 3.8 的备用方案：根据行号提取
                    lines = content.splitlines()
                    if node.lineno and node.end_lineno:
                        class_code_content = "\n".join(lines[node.lineno - 1 : node.end_lineno])
            except Exception as e:
                logger.debug("ast.parser.python.class_code_extract_failed", message=f"提取类代码块失败: {str(e)}")
            
            class_node = ASTNode(
                node_type="Class",
                name=node.name,
                start_line=node.lineno,
                end_line=node.end_lineno or node.lineno,
                metadata={
                    "bases": [self._get_name(base) for base in node.bases],
                    "decorators": [self._get_name(dec) for dec in node.decorator_list],
                    "code_content": class_code_content,  # 存储代码块内容
                },
            )
            parent.add_child(class_node)
            
            # 访问类体
            for item in node.body:
                self._visit_node(item, class_node, content)
        
        elif isinstance(node, ast.FunctionDef) or isinstance(node, ast.AsyncFunctionDef):
            # 提取函数代码块内容
            func_code_content = None
            try:
                # Python 3.8+ 支持 ast.get_source_segment
                if hasattr(ast, "get_source_segment"):
                    func_code_content = ast.get_source_segment(content, node)
                else:
                    # Python < 3.8 的备用方案：根据行号提取
                    lines = content.splitlines()
                    if node.lineno and node.end_lineno:
                        func_code_content = "\n".join(lines[node.lineno - 1 : node.end_lineno])
            except Exception as e:
                logger.debug("ast.parser.python.func_code_extract_failed", message=f"提取函数代码块失败: {str(e)}")
            
            func_node = ASTNode(
                node_type="Function",
                name=node.name,
                start_line=node.lineno,
                end_line=node.end_lineno or node.lineno,
                metadata={
                    "args": [arg.arg for arg in node.args.args],
                    "decorators": [self._get_name(dec) for dec in node.decorator_list],
                    "is_async": isinstance(node, ast.AsyncFunctionDef),
                    "code_content": func_code_content,  # 存储代码块内容
                },
            )
            parent.add_child(func_node)
            
            # 访问函数体
            for item in node.body:
                self._visit_node(item, func_node, content)
        
        elif isinstance(node, ast.Assign):
            # 变量赋值
            for target in node.targets:
                if isinstance(target, ast.Name):
                    var_node = ASTNode(
                        node_type="Variable",
                        name=target.id,
                        start_line=node.lineno,
                        end_line=node.end_lineno or node.lineno,
                        metadata={"value_type": type(node.value).__name__},
                    )
                    parent.add_child(var_node)
        
        # 递归访问子节点
        for child in ast.iter_child_nodes(node):
            self._visit_node(child, parent, content)
    
    def _get_name(self, node: ast.AST) -> str:
        """获取节点名称"""
        if isinstance(node, ast.Name):
            return node.id
        elif isinstance(node, ast.Attribute):
            return f"{self._get_name(node.value)}.{node.attr}"
        elif isinstance(node, ast.Constant):
            return str(node.value)
        else:
            return type(node).__name__
    
    def extract_relationships(self, root_node: ASTNode) -> Dict[str, List[Dict[str, Any]]]:
        """提取代码关系"""
        relationships = {
            "CONTAINS": [],
            "CALLS": [],
            "DEPENDS_ON": [],
            "ACCESSES": [],
        }
        
        def traverse(node: ASTNode):
            # CONTAINS 关系（父节点包含子节点）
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
                traverse(child)
        
        traverse(root_node)
        
        return relationships

