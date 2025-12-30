"""
代码实体提取器
从用户查询中提取函数名、类名、文件名等代码实体
"""

import os
import re
from typing import List, Tuple


class EntityExtractor:
    """代码实体提取器"""
    
    @staticmethod
    def extract_entities(query: str) -> List[Tuple[str, str]]:
        """
        从用户查询中提取代码实体
        
        提取模式：
        - 函数名：驼峰命名、下划线命名
        - 类名：首字母大写的驼峰命名
        - 文件名：带扩展名的路径
        - 通用查询：识别"有哪些类"、"代码结构"等通用查询
        
        Args:
            query: 用户查询字符串
            
        Returns:
            [(entity_type, entity_name), ...]
            特殊实体类型：
            - "general_class_query": 通用类查询（如"有哪些类"）
            - "general_function_query": 通用函数查询（如"有哪些函数"）
            - "general_structure_query": 通用结构查询（如"代码结构"）
        """
        entities = []
        
        # 检测通用查询模式（优先检测，因为可能包含其他实体）
        query_lower = query.lower()
        
        # 通用类查询
        general_class_patterns = [
            r'代码类.*有.*[几多少]',
            r'[有].*[几多少].*类',
            r'类.*[列表清单]',
            r'所有.*类',
            r'项目.*类',
            r'class.*list|classes|all.*class',
        ]
        for pattern in general_class_patterns:
            if re.search(pattern, query_lower):
                entities.append(("general_class_query", "all_classes"))
                break
        
        # 通用函数查询
        general_function_patterns = [
            r'代码.*函数.*[几多少]',
            r'[有].*[几多少].*函数',
            r'函数.*[列表清单]',
            r'所有.*函数',
            r'项目.*函数',
            r'function.*list|functions|all.*function',
        ]
        for pattern in general_function_patterns:
            if re.search(pattern, query_lower):
                entities.append(("general_function_query", "all_functions"))
                break
        
        # 通用结构查询
        general_structure_patterns = [
            r'代码结构',
            r'项目结构',
            r'代码.*组织',
            r'代码.*架构',
            r'code.*structure|project.*structure',
        ]
        for pattern in general_structure_patterns:
            if re.search(pattern, query_lower):
                entities.append(("general_structure_query", "all_structure"))
                break
        
        # 提取函数名（常见模式）
        # 例如：getUser, create_user, handleRequest
        function_patterns = [
            r'\b([a-z][a-zA-Z0-9_]*)\s*(?:函数|方法|function|method)',
            r'(?:函数|方法|function|method)\s+([a-z][a-zA-Z0-9_]*)',
            r'([a-z][a-zA-Z0-9_]*)\s*\(',  # 函数调用模式
        ]
        
        for pattern in function_patterns:
            matches = re.finditer(pattern, query, re.IGNORECASE)
            for match in matches:
                name = match.group(1)
                if len(name) > 2:  # 过滤太短的名称
                    entities.append(("function", name))
        
        # 提取类名（首字母大写）
        # 例如：UserService, ApiController
        class_patterns = [
            r'\b([A-Z][a-zA-Z0-9_]*)\s*(?:类|class)',
            r'(?:类|class)\s+([A-Z][a-zA-Z0-9_]*)',
            r'\b([A-Z][a-zA-Z0-9_]*)\s*(?:的|of|in)',
        ]
        
        for pattern in class_patterns:
            matches = re.finditer(pattern, query, re.IGNORECASE)
            for match in matches:
                name = match.group(1)
                if len(name) > 2:
                    entities.append(("class", name))
        
        # 提取文件名
        # 支持多种格式：
        # - 相对路径：src/core/file.ts
        # - 绝对路径：E:\path\to\file.ts 或 /path/to/file.ts
        # - 带引号：'file.ts' 或 "file.ts"
        file_patterns = [
            # Windows 绝对路径：E:\path\to\file.ts
            r'([A-Za-z]:[\\/][^\s<>"|?*]+\.(?:py|ts|js|tsx|jsx|java|go|rs|cs|cpp|c|h|hpp))',
            # Unix 绝对路径：/path/to/file.ts
            r'(/[^\s<>"|?*]+\.(?:py|ts|js|tsx|jsx|java|go|rs|cs|cpp|c|h|hpp))',
            # 相对路径：src/core/file.ts 或 file.ts
            r'\b([a-zA-Z0-9_/\\\-]+\.(?:py|ts|js|tsx|jsx|java|go|rs|cs|cpp|c|h|hpp))\b',
        ]
        
        for pattern in file_patterns:
            matches = re.finditer(pattern, query)
            for match in matches:
                file_path = match.group(1)
                # 清理可能的引号
                file_path = file_path.strip('"\'')
                if len(file_path) > 3:  # 至少包含文件名和扩展名
                    entities.append(("file", file_path))
        
        # 去重
        return list(set(entities))
    
    @staticmethod
    def extract_entities_from_files(file_paths: List[str]) -> List[Tuple[str, str]]:
        """
        从文件路径中提取可能的实体名
        
        Args:
            file_paths: 文件路径列表
            
        Returns:
            [(entity_type, entity_name), ...]
        """
        entities = []
        
        for file_path in file_paths:
            # 从文件名提取类名（去掉扩展名，转换为驼峰）
            filename = os.path.basename(file_path)
            name_without_ext = os.path.splitext(filename)[0]
            
            # 转换为类名（下划线转驼峰）
            if '_' in name_without_ext:
                parts = name_without_ext.split('_')
                class_name = ''.join(word.capitalize() for word in parts)
                entities.append(("class", class_name))
            
            entities.append(("file", file_path))
        
        return entities
    
    @staticmethod
    def extract_entities_from_history(messages: List[str]) -> List[Tuple[str, str]]:
        """
        从对话历史中提取代码实体
        
        用于多轮对话场景，例如：
        - 第一轮："UserService 类有哪些方法？"
        - 第二轮："优化它" → 需要知道"它"指的是 UserService
        
        Args:
            messages: 历史消息列表（最近的用户消息）
            
        Returns:
            [(entity_type, entity_name), ...]
        """
        all_entities = []
        
        # 从所有历史消息中提取实体
        for message in messages:
            entities = EntityExtractor.extract_entities(message)
            all_entities.extend(entities)
        
        # 去重，保留最近出现的实体（更可能是当前讨论的对象）
        seen = set()
        unique_entities = []
        for entity in reversed(all_entities):  # 从最新到最旧
            if entity not in seen:
                seen.add(entity)
                unique_entities.insert(0, entity)  # 保持时间顺序
        
        return unique_entities

