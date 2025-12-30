"""
能力模型模块
提供能力定义、注册、加载、执行、评估、组合等功能
"""

from backend.src.modules.capability.models import (
    CapabilityDefinition,
    CapabilityType,
    CapabilityStatus,
    CapabilityMetadata,
    CapabilityImplementation,
    ToolImplementation,
    ToolSetImplementation,
    LLMCapabilityImplementation,
    CompositeImplementation,
    MethodologyImplementation,
    CapabilityQualityStandards,
)

from backend.src.modules.capability.registry import CapabilityRegistry
from backend.src.modules.capability.loader import CapabilityLoader
from backend.src.modules.capability.executor import CapabilityExecutor
from backend.src.modules.capability.evaluator import CapabilityEvaluator, CapabilityEvaluationResult
from backend.src.modules.capability.composer import CapabilityComposer
from backend.src.modules.capability.manager import CapabilityManager, get_capability_manager

__all__ = [
    # Models
    "CapabilityDefinition",
    "CapabilityType",
    "CapabilityStatus",
    "CapabilityMetadata",
    "CapabilityImplementation",
    "ToolImplementation",
    "ToolSetImplementation",
    "LLMCapabilityImplementation",
    "CompositeImplementation",
    "MethodologyImplementation",
    "CapabilityQualityStandards",
    # Registry
    "CapabilityRegistry",
    # Loader
    "CapabilityLoader",
    # Executor
    "CapabilityExecutor",
    # Evaluator
    "CapabilityEvaluator",
    "CapabilityEvaluationResult",
    # Composer
    "CapabilityComposer",
    # Manager
    "CapabilityManager",
    "get_capability_manager",
]

