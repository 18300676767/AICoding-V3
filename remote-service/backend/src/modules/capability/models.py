"""
能力模型数据结构定义
"""

from typing import Literal, Optional, List, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime
from enum import Enum


class CapabilityType(str, Enum):
    """能力类型"""
    TOOL = "tool"  # 工具能力
    TOOL_SET = "tool_set"  # 工具组合能力
    LLM_CAPABILITY = "llm_capability"  # LLM能力
    COMPOSITE = "composite"  # 复合能力
    METHODOLOGY = "methodology"  # 方法论能力


class CapabilityStatus(str, Enum):
    """能力状态"""
    ACTIVE = "active"
    DEPRECATED = "deprecated"
    EXPERIMENTAL = "experimental"


class ToolImplementation(BaseModel):
    """工具能力实现"""
    type: Literal["tool"] = "tool"
    tool_name: str
    alternative_tools: Optional[List[str]] = None


class ToolSetImplementation(BaseModel):
    """工具组合能力实现"""
    type: Literal["tool_set"] = "tool_set"
    tools: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="工具列表，每个工具包含order、purpose、tool_name等字段"
    )
    execution_strategy: Literal["sequential", "parallel"] = "sequential"


class LLMCapabilityImplementation(BaseModel):
    """LLM能力实现"""
    type: Literal["llm_capability"] = "llm_capability"
    prompt_module: str = Field(description="提示词模块路径，如'capabilities/reading_capability.yaml'")
    available_tools: Optional[List[str]] = None


class CompositeImplementation(BaseModel):
    """复合能力实现"""
    type: Literal["composite"] = "composite"
    capabilities: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="能力列表，每个能力包含capability_id、order、depends_on等字段"
    )


class MethodologyImplementation(BaseModel):
    """方法论能力实现"""
    type: Literal["methodology"] = "methodology"
    methodology_name: str = Field(description="方法论名称，如'PDCA'、'5W2H'")
    workflow: Dict[str, Any] = Field(description="工作流程定义")


class CapabilityImplementation(BaseModel):
    """能力实现（联合类型）"""
    capability_type: CapabilityType
    
    # 根据capability_type选择对应的实现
    tool: Optional[ToolImplementation] = None
    tool_set: Optional[ToolSetImplementation] = None
    llm_capability: Optional[LLMCapabilityImplementation] = None
    composite: Optional[CompositeImplementation] = None
    methodology: Optional[MethodologyImplementation] = None
    
    def get_implementation(self) -> Any:
        """获取实际的实现对象"""
        if self.capability_type == CapabilityType.TOOL:
            return self.tool
        elif self.capability_type == CapabilityType.TOOL_SET:
            return self.tool_set
        elif self.capability_type == CapabilityType.LLM_CAPABILITY:
            return self.llm_capability
        elif self.capability_type == CapabilityType.COMPOSITE:
            return self.composite
        elif self.capability_type == CapabilityType.METHODOLOGY:
            return self.methodology
        else:
            raise ValueError(f"不支持的能力类型: {self.capability_type}")


class CapabilityQualityStandards(BaseModel):
    """能力质量标准"""
    standards: List[str] = Field(
        default_factory=list,
        description="质量标准列表，如'必须基于实际读取的内容进行分析'"
    )
    evaluation_criteria: Optional[Dict[str, Any]] = Field(
        default=None,
        description="评估标准，包含质量分数计算规则等"
    )


class CapabilityMetadata(BaseModel):
    """能力元数据"""
    capability_id: str = Field(description="能力ID，唯一标识符")
    capability_name: str = Field(description="能力名称")
    description: str = Field(description="能力描述")
    version: str = Field(default="1.0.0", description="版本号，格式：major.minor.patch")
    status: CapabilityStatus = Field(default=CapabilityStatus.ACTIVE, description="能力状态")
    category: Optional[str] = Field(default=None, description="类别：base, composite, methodology")
    tags: Optional[List[str]] = Field(default=None, description="标签列表")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: datetime = Field(default_factory=datetime.now, description="更新时间")


class CapabilityDefinition(BaseModel):
    """能力定义"""
    metadata: CapabilityMetadata
    capability_type: CapabilityType
    implementation: CapabilityImplementation
    quality_standards: CapabilityQualityStandards
    dependencies: Optional[List[str]] = Field(
        default=None,
        description="依赖的能力ID列表"
    )
    role_requirements: Optional[Dict[str, Literal["required", "optional", "not_required"]]] = Field(
        default=None,
        description="角色能力要求，如{'senior_engineer': 'required', 'architect': 'optional'}"
    )
    
    def validate(self) -> bool:
        """
        验证能力定义
        
        Returns:
            是否有效
        """
        # 验证实现类型与capability_type匹配
        impl = self.implementation.get_implementation()
        if impl is None:
            return False
        
        # 验证实现类型
        if self.capability_type == CapabilityType.TOOL and not isinstance(impl, ToolImplementation):
            return False
        elif self.capability_type == CapabilityType.TOOL_SET and not isinstance(impl, ToolSetImplementation):
            return False
        elif self.capability_type == CapabilityType.LLM_CAPABILITY and not isinstance(impl, LLMCapabilityImplementation):
            return False
        elif self.capability_type == CapabilityType.COMPOSITE and not isinstance(impl, CompositeImplementation):
            return False
        elif self.capability_type == CapabilityType.METHODOLOGY and not isinstance(impl, MethodologyImplementation):
            return False
        
        return True

