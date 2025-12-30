"""
AST 解析器工厂
根据文件类型选择合适的解析器
"""

from pathlib import Path
from typing import Optional

from .base import BaseASTParser
from .python_parser import PythonASTParser
from .typescript_parser import TypeScriptASTParser
from .javascript_parser import JavaScriptASTParser
from ...logger import get_logger

logger = get_logger(__name__)


class ASTParserFactory:
    """AST 解析器工厂"""
    
    # 支持的语言和对应的解析器
    PARSERS = {
        "python": PythonASTParser,
        "typescript": TypeScriptASTParser,
        "javascript": JavaScriptASTParser,
        # TODO: 添加更多语言的解析器
        # "java": JavaASTParser,
        # "go": GoASTParser,
    }
    
    # 文件扩展名到语言的映射
    EXTENSION_MAP = {
        ".py": "python",
        ".pyw": "python",
        ".ts": "typescript",
        ".tsx": "typescript",
        ".js": "javascript",
        ".jsx": "javascript",
        ".mjs": "javascript",
        # TODO: 添加更多扩展名
        # ".java": "java",
        # ".go": "go",
    }
    
    @classmethod
    def get_parser(cls, file_path: Path) -> Optional[BaseASTParser]:
        """
        根据文件路径获取合适的解析器
        
        Args:
            file_path: 文件路径
            
        Returns:
            AST 解析器实例，如果不支持则返回 None
        """
        ext = file_path.suffix.lower()
        language = cls.EXTENSION_MAP.get(ext)
        
        if not language:
            logger.debug("ast.parser.factory.unsupported", message="不支持的文件类型", extension=ext, file_path=str(file_path))
            return None
        
        parser_class = cls.PARSERS.get(language)
        if not parser_class:
            logger.warning("ast.parser.factory.no_parser", message="未找到解析器", language=language)
            return None
        
        return parser_class()
    
    @classmethod
    def is_supported(cls, file_path: Path) -> bool:
        """
        检查文件是否支持 AST 解析
        
        Args:
            file_path: 文件路径
            
        Returns:
            是否支持
        """
        ext = file_path.suffix.lower()
        return ext in cls.EXTENSION_MAP

