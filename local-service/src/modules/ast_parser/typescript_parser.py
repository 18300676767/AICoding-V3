"""
TypeScript AST 解析器
使用 tree-sitter-typescript
"""

try:
    import tree_sitter_typescript as tstypescript
    from tree_sitter import Language, Parser, Node
    TS_LANGUAGE_AVAILABLE = True
except ImportError:
    TS_LANGUAGE_AVAILABLE = False
    tstypescript = None
    Language = None

from pathlib import Path
from typing import Any, Dict, List, Optional

from .base import ASTNode, BaseASTParser
from ...logger import get_logger

logger = get_logger(__name__)

# 初始化 TypeScript 语言
if TS_LANGUAGE_AVAILABLE and Language:
    try:
        TS_LANGUAGE = Language(tstypescript.language_typescript())
    except Exception as e:
        logger.warning("ast.parser.typescript.init_failed", message="TypeScript 语言初始化失败", error=str(e))
        TS_LANGUAGE = None
        TS_LANGUAGE_AVAILABLE = False
else:
    TS_LANGUAGE = None


class TypeScriptASTParser(BaseASTParser):
    """TypeScript AST 解析器"""
    
    def __init__(self):
        """初始化 TypeScript 解析器"""
        if not TS_LANGUAGE_AVAILABLE or TS_LANGUAGE is None:
            raise ImportError("tree-sitter-typescript 未安装或初始化失败，请运行: pip install tree-sitter-typescript")
        self.parser = Parser(TS_LANGUAGE)
    
    def parse_file(self, file_path: Path) -> Optional[ASTNode]:
        """解析文件"""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
            return self.parse_content(content, file_path)
        except Exception as e:
            logger.error("ast.parser.typescript.file_error", message="解析文件失败", file_path=str(file_path), error=str(e))
            return None
    
    def parse_content(self, content: str, file_path: Optional[Path] = None) -> Optional[ASTNode]:
        """解析代码内容"""
        try:
            tree = self.parser.parse(bytes(content, "utf8"))
            root_node_tree = tree.root_node
            
            if not root_node_tree:
                logger.warning("ast.parser.typescript.empty_tree", message="AST 树为空", file_path=str(file_path) if file_path else "<string>")
                return None
            
            # 创建根节点
            root_node = ASTNode(
                node_type="SourceFile",
                name=file_path.name if file_path else "<string>",
                start_line=root_node_tree.start_point[0] + 1,
                end_line=root_node_tree.end_point[0] + 1,
                start_col=root_node_tree.start_point[1],
                end_col=root_node_tree.end_point[1],
                metadata={"file_path": str(file_path) if file_path else None},
            )
            
            # 遍历 AST
            self._visit_node(root_node_tree, root_node, content)
            
            return root_node
        except Exception as e:
            logger.error("ast.parser.typescript.parse_error", message="解析失败", file_path=str(file_path) if file_path else "<string>", error=str(e), exc_info=True)
            return None
    
    def _visit_node(self, node: Node, parent: ASTNode, content: str):
        """访问 tree-sitter 节点"""
        node_type = node.type
        
        # 类声明
        if node_type == "class_declaration":
            name_node = self._get_child_by_type(node, "type_identifier") or self._get_child_by_type(node, "identifier")
            name = self._get_node_text(name_node, content) if name_node else "Anonymous"
            
            # 提取类代码块内容
            class_code_content = None
            try:
                class_code_content = self._get_node_text(node, content)
            except Exception as e:
                logger.debug("ast.parser.ts.class_code_extract_failed", message=f"提取类代码块失败: {str(e)}")
            
            class_node = ASTNode(
                node_type="Class",
                name=name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
                metadata={
                    "modifiers": self._get_modifiers(node, content),
                    "extends": self._get_extends(node, content),
                    "implements": self._get_implements(node, content),
                    "code_content": class_code_content,  # 存储代码块内容
                },
            )
            parent.add_child(class_node)
            
            # 访问类体
            body_node = self._get_child_by_type(node, "class_body")
            if body_node:
                for child in body_node.children:
                    self._visit_node(child, class_node, content)
        
        # 函数声明和方法定义
        elif node_type in ["function_declaration", "method_definition", "arrow_function"]:
            name_node = self._get_child_by_type(node, "property_identifier") or self._get_child_by_type(node, "identifier")
            name = self._get_node_text(name_node, content) if name_node else "Anonymous"
            
            # 提取函数代码块内容
            func_code_content = None
            try:
                func_code_content = self._get_node_text(node, content)
            except Exception as e:
                logger.debug("ast.parser.ts.func_code_extract_failed", message=f"提取函数代码块失败: {str(e)}")
            
            func_node = ASTNode(
                node_type="Function",
                name=name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
                metadata={
                    "modifiers": self._get_modifiers(node, content),
                    "parameters": self._get_parameters(node, content),
                    "return_type": self._get_return_type(node, content),
                    "is_async": "async" in self._get_modifiers(node, content),
                    "is_arrow": node_type == "arrow_function",
                    "code_content": func_code_content,  # 存储代码块内容
                },
            )
            parent.add_child(func_node)
            
            # 访问函数体
            body_node = self._get_child_by_type(node, "statement_block") or self._get_child_by_type(node, "expression")
            if body_node:
                for child in body_node.children:
                    if child.type != "}":  # 跳过结束大括号
                        self._visit_node(child, func_node, content)
        
        # 接口声明
        elif node_type == "interface_declaration":
            name_node = self._get_child_by_type(node, "type_identifier")
            name = self._get_node_text(name_node, content) if name_node else "Anonymous"
            
            interface_node = ASTNode(
                node_type="Interface",
                name=name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
                metadata={
                    "extends": self._get_extends(node, content),
                },
            )
            parent.add_child(interface_node)
        
        # 类型别名
        elif node_type == "type_alias_declaration":
            name_node = self._get_child_by_type(node, "type_identifier")
            name = self._get_node_text(name_node, content) if name_node else "Anonymous"
            
            type_node = ASTNode(
                node_type="TypeAlias",
                name=name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
            )
            parent.add_child(type_node)
        
        # 变量声明
        elif node_type in ["variable_declaration", "lexical_declaration"]:
            for child in node.children:
                if child.type == "variable_declarator":
                    name_node = self._get_child_by_type(child, "identifier") or self._get_child_by_type(child, "object_pattern")
                    name = self._get_node_text(name_node, content) if name_node else "Anonymous"
                    
                    var_node = ASTNode(
                        node_type="Variable",
                        name=name,
                        start_line=child.start_point[0] + 1,
                        end_line=child.end_point[0] + 1,
                        start_col=child.start_point[1],
                        end_col=child.end_point[1],
                        metadata={
                            "kind": node_type,
                            "type": self._get_variable_type(child, content),
                        },
                    )
                    parent.add_child(var_node)
        
        # 导入声明
        elif node_type == "import_statement":
            import_node = ASTNode(
                node_type="Import",
                name=self._get_import_source(node, content),
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
                metadata={
                    "imports": self._get_import_names(node, content),
                    "is_type_only": self._has_child_type(node, "type"),
                },
            )
            parent.add_child(import_node)
        
        # 导出声明
        elif node_type in ["export_statement", "export_declaration"]:
            export_node = ASTNode(
                node_type="Export",
                name="export",
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                start_col=node.start_point[1],
                end_col=node.end_point[1],
                metadata={
                    "is_default": self._has_child_type(node, "default"),
                    "is_type_only": self._has_child_type(node, "type"),
                },
            )
            parent.add_child(export_node)
        
        # 递归访问子节点（对于未特殊处理的节点）
        else:
            for child in node.children:
                # 跳过一些无意义的节点
                if child.type not in ["{", "}", "(", ")", "[", "]", ";", ",", ".", "=", ":", "=>"]:
                    self._visit_node(child, parent, content)
    
    def _get_child_by_type(self, node: Node, node_type: str) -> Optional[Node]:
        """获取指定类型的子节点"""
        for child in node.children:
            if child.type == node_type:
                return child
        return None
    
    def _get_node_text(self, node: Optional[Node], content: str) -> str:
        """获取节点的文本内容"""
        if not node:
            return ""
        start_byte = node.start_byte
        end_byte = node.end_byte
        return content[start_byte:end_byte].strip()
    
    def _get_modifiers(self, node: Node, content: str) -> List[str]:
        """获取修饰符（public, private, async 等）"""
        modifiers = []
        for child in node.children:
            if child.type in ["public", "private", "protected", "static", "async", "readonly", "abstract"]:
                modifiers.append(child.type)
        return modifiers
    
    def _get_extends(self, node: Node, content: str) -> List[str]:
        """获取继承的类/接口"""
        extends = []
        extends_node = self._get_child_by_type(node, "extends_clause")
        if extends_node:
            for child in extends_node.children:
                if child.type == "type_identifier" or child.type == "identifier":
                    extends.append(self._get_node_text(child, content))
        return extends
    
    def _get_implements(self, node: Node, content: str) -> List[str]:
        """获取实现的接口"""
        implements = []
        implements_node = self._get_child_by_type(node, "implements_clause")
        if implements_node:
            for child in implements_node.children:
                if child.type == "type_identifier":
                    implements.append(self._get_node_text(child, content))
        return implements
    
    def _get_parameters(self, node: Node, content: str) -> List[Dict[str, str]]:
        """获取函数参数"""
        parameters = []
        params_node = self._get_child_by_type(node, "formal_parameters")
        if params_node:
            for child in params_node.children:
                if child.type == "required_parameter" or child.type == "optional_parameter":
                    name_node = self._get_child_by_type(child, "identifier") or self._get_child_by_type(child, "property_identifier")
                    type_node = self._get_child_by_type(child, "type_annotation")
                    parameters.append({
                        "name": self._get_node_text(name_node, content) if name_node else "Anonymous",
                        "type": self._get_node_text(type_node, content) if type_node else "any",
                        "optional": child.type == "optional_parameter",
                    })
        return parameters
    
    def _get_return_type(self, node: Node, content: str) -> str:
        """获取返回类型"""
        type_node = self._get_child_by_type(node, "type_annotation")
        if type_node:
            return_type_node = self._get_child_by_type(type_node, "predefined_type") or self._get_child_by_type(type_node, "type_identifier")
            return self._get_node_text(return_type_node, content) if return_type_node else "any"
        return "any"
    
    def _get_variable_type(self, node: Node, content: str) -> str:
        """获取变量类型"""
        type_node = self._get_child_by_type(node, "type_annotation")
        if type_node:
            return self._get_node_text(type_node, content)
        return "any"
    
    def _get_import_source(self, node: Node, content: str) -> str:
        """获取导入源"""
        source_node = self._get_child_by_type(node, "string")
        if source_node:
            text = self._get_node_text(source_node, content)
            # 移除引号
            return text.strip('"').strip("'")
        return ""
    
    def _get_import_names(self, node: Node, content: str) -> List[str]:
        """获取导入的名称"""
        names = []
        import_clause = self._get_child_by_type(node, "import_clause")
        if import_clause:
            # 命名导入
            named_imports = self._get_child_by_type(import_clause, "named_imports")
            if named_imports:
                for child in named_imports.children:
                    if child.type == "import_specifier":
                        name_node = self._get_child_by_type(child, "identifier") or self._get_child_by_type(child, "property_identifier")
                        if name_node:
                            names.append(self._get_node_text(name_node, content))
            # 默认导入
            default_import = self._get_child_by_type(import_clause, "identifier")
            if default_import:
                names.append(self._get_node_text(default_import, content))
        return names
    
    def _has_child_type(self, node: Node, node_type: str) -> bool:
        """检查是否有指定类型的子节点"""
        return self._get_child_by_type(node, node_type) is not None
    
    def extract_relationships(self, root_node: ASTNode) -> Dict[str, List[Dict[str, Any]]]:
        """提取代码关系"""
        relationships = {
            "CONTAINS": [],
            "CALLS": [],
            "DEPENDS_ON": [],
            "ACCESSES": [],
            "EXTENDS": [],
            "IMPLEMENTS": [],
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
                
                # EXTENDS 关系
                if child.metadata.get("extends"):
                    for extends_name in child.metadata["extends"]:
                        relationships["EXTENDS"].append({
                            "from": {
                                "type": child.node_type,
                                "name": child.name,
                                "line": child.start_line,
                            },
                            "to": {
                                "type": "Class",
                                "name": extends_name,
                            },
                        })
                
                # IMPLEMENTS 关系
                if child.metadata.get("implements"):
                    for implements_name in child.metadata["implements"]:
                        relationships["IMPLEMENTS"].append({
                            "from": {
                                "type": child.node_type,
                                "name": child.name,
                                "line": child.start_line,
                            },
                            "to": {
                                "type": "Interface",
                                "name": implements_name,
                            },
                        })
                
                # DEPENDS_ON 关系（导入）
                if child.node_type == "Import":
                    relationships["DEPENDS_ON"].append({
                        "from": {
                            "type": node.node_type,
                            "name": node.name,
                            "line": node.start_line,
                        },
                        "to": {
                            "type": "Module",
                            "name": child.name,
                        },
                    })
                
                traverse(child)
        
        traverse(root_node)
        
        return relationships

