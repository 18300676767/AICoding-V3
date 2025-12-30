"""
统一任务链构建器
基于PDCA/5W2H方法论构建任务链，不再区分意图类型
"""

from typing import Any

from backend.src.logger import get_logger
from backend.src.modules.intent.detector import IntentResult

from .task_chain import TaskChain, TaskChainBuilder, TaskNode

logger = get_logger(__name__)


class UnifiedTaskChainBuilder(TaskChainBuilder):
    """统一任务链构建器（所有问题都使用）"""
    
    async def build(
        self,
        intent: IntentResult,
        context: dict[str, Any],
        available_tools: list[dict[str, Any]],
    ) -> TaskChain:
        """
        使用PDCA/5W2H方法论构建任务链
        
        Args:
            intent: 意图识别结果（在统一任务链中主要用于兼容，实际不区分意图）
            context: 上下文信息（必须包含message和workspace_root）
            available_tools: 可用工具列表
            
        Returns:
            任务链
        """
        user_query = context.get("message", "")
        workspace_root = context.get("workspace_root", ".")
        
        logger.info(
            "unified.task_chain.build.start",
            message="开始构建统一任务链",
            user_query=user_query[:100],
            workspace_root=workspace_root
        )
        
        nodes: list[TaskNode] = []
        
        # 使用5W2H分析用户问题
        # What: 用户想要什么？
        # How: 如何实现？（使用哪些工具？）
        
        # 1. 分析用户问题，识别需要的信息类型
        query_lower = user_query.lower()
        
        # 代码清单、文件列表相关
        if any(keyword in query_lower for keyword in ["代码清单", "文件列表", "有哪些文件", "项目文件", "代码文件"]):
            nodes.append(
                TaskNode(
                    tool_name="list_files",
                    params={"directory": workspace_root, "recursive": True},
                    reason="获取项目完整文件列表",
                    depends_on=[],
                )
            )
            nodes.append(
                TaskNode(
                    tool_name="query_ast_structure",
                    params={"workspace_root": workspace_root},
                    reason="获取项目代码结构（类、函数列表）",
                    depends_on=[f"0_list_files"],
                )
            )
        
        # 代码结构相关（类、函数列表）
        elif any(keyword in query_lower for keyword in ["有哪些类", "有哪些函数", "代码结构", "类列表", "函数列表"]):
            nodes.append(
                TaskNode(
                    tool_name="query_ast_structure",
                    params={"workspace_root": workspace_root},
                    reason="查询项目代码结构（类、函数列表）",
                    depends_on=[],
                )
            )
        
        # 代码优化、分析相关
        elif any(keyword in query_lower for keyword in ["优化", "分析", "review", "审查", "重构"]):
            # 先查询AST结构，再读取关键文件
            nodes.append(
                TaskNode(
                    tool_name="query_ast_structure",
                    params={"workspace_root": workspace_root},
                    reason="查询代码结构，识别需要分析的文件",
                    depends_on=[],
                )
            )
            nodes.append(
                TaskNode(
                    tool_name="analyze_code_structure",
                    params={"workspace_root": workspace_root},
                    reason="分析代码结构和潜在问题",
                    depends_on=[f"0_query_ast_structure"],
                )
            )
        
        # 代码实现、逻辑相关
        elif any(keyword in query_lower for keyword in ["代码实现", "代码逻辑", "如何实现", "方法实现", "函数实现"]):
            # 先查询AST找到相关文件，再读取内容
            nodes.append(
                TaskNode(
                    tool_name="query_ast_structure",
                    params={"workspace_root": workspace_root},
                    reason="查询代码结构，找到相关文件",
                    depends_on=[],
                )
            )
            # 注意：具体的文件路径需要从第一个任务的输出中获取
        
        # 项目信息相关
        elif any(keyword in query_lower for keyword in ["项目介绍", "项目功能", "项目概述", "技术栈", "架构"]):
            nodes.append(
                TaskNode(
                    tool_name="query_project_summary",
                    params={"workspace_root": workspace_root},
                    reason="查询项目概述信息",
                    depends_on=[],
                )
            )
        
        # 调用关系、依赖关系相关
        elif any(keyword in query_lower for keyword in ["调用关系", "依赖关系", "影响范围", "调用链"]):
            # 提取实体（类、函数名）
            from backend.src.modules.context.entity_extractor import EntityExtractor
            extractor = EntityExtractor()
            entities = extractor.extract_entities(user_query)
            
            if entities.get("functions"):
                function_name = entities["functions"][0]
                nodes.append(
                    TaskNode(
                        tool_name="query_code_relationships",
                        params={
                            "workspace_root": workspace_root,
                            "entity_type": "function",
                            "entity_name": function_name,
                            "relationship_type": "calls",
                            "depth": 3,
                        },
                        reason=f"查询{function_name}的调用关系",
                        depends_on=[],
                    )
                )
            elif entities.get("classes"):
                class_name = entities["classes"][0]
                nodes.append(
                    TaskNode(
                        tool_name="query_code_relationships",
                        params={
                            "workspace_root": workspace_root,
                            "entity_type": "class",
                            "entity_name": class_name,
                            "depth": 3,
                        },
                        reason=f"查询{class_name}的依赖关系",
                        depends_on=[],
                    )
                )
            else:
                # 如果没有提取到实体，先查询AST结构
                nodes.append(
                    TaskNode(
                        tool_name="query_ast_structure",
                        params={"workspace_root": workspace_root},
                        reason="查询代码结构，识别需要分析关系的实体",
                        depends_on=[],
                    )
                )
        
        # 默认：对于需要工具调用的询问，至少列出文件
        elif any(keyword in query_lower for keyword in ["实现", "在", "文件", "代码", "方法", "函数", "类"]):
            nodes.append(
                TaskNode(
                    tool_name="list_files",
                    params={"directory": workspace_root, "recursive": False},
                    reason="了解项目结构",
                    depends_on=[],
                )
            )
        
        # 如果没有任何匹配，至少查询项目结构
        if not nodes:
            nodes.append(
                TaskNode(
                    tool_name="query_ast_structure",
                    params={"workspace_root": workspace_root},
                    reason="查询项目代码结构",
                    depends_on=[],
                )
            )
        
        # 生成执行顺序
        execution_order = [f"{i}_{node.tool_name}" for i, node in enumerate(nodes)]
        
        # 定义Check标准
        check_standard = "是否解决了用户问题？信息是否完整？"
        
        chain = TaskChain(nodes=nodes, execution_order=execution_order)
        chain.check_standard = check_standard  # 添加check标准
        
        logger.info(
            "unified.task_chain.built",
            message="统一任务链构建完成",
            node_count=len(nodes),
            execution_order=execution_order
        )
        
        return chain

