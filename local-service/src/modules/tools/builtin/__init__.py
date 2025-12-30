"""
内置工具注册
"""

from .analysis import analyze_code_structure
from .exec import execute_command
from .file import apply_code_changes, list_files, read_file, search_code
from .validation import check_syntax
from ..registry import tool_registry

# 注册所有内置工具
def register_builtin_tools():
    """注册所有内置工具"""
    tool_registry.register(read_file.read_file_tool)
    tool_registry.register(list_files.list_files_tool)
    tool_registry.register(search_code.search_code_tool)
    tool_registry.register(apply_code_changes.apply_code_changes_tool)
    tool_registry.register(execute_command.execute_command_tool)
    tool_registry.register(analyze_code_structure.analyze_code_structure_tool)
    tool_registry.register(check_syntax.check_syntax_tool)
    
    from src.logger import get_logger
    logger = get_logger(__name__)
    logger.info("tools.builtin.registered", message="内置工具已注册")

