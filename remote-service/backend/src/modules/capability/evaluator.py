"""
能力评估器
评估能力的执行质量，提供优化建议
"""

from typing import Dict, Any, List, Optional
from datetime import datetime
from pydantic import BaseModel, Field
from backend.src.logger import get_logger
from backend.src.modules.capability.models import CapabilityDefinition

logger = get_logger(__name__)


class CapabilityEvaluationResult(BaseModel):
    """能力评估结果"""
    capability_id: str
    execution_time: float = Field(description="执行时间（秒）")
    success: bool = Field(description="是否成功")
    quality_score: float = Field(description="质量分数（0-1）", ge=0.0, le=1.0)
    quality_details: Dict[str, Any] = Field(default_factory=dict, description="质量详情")
    error: Optional[str] = Field(default=None, description="错误信息")
    timestamp: datetime = Field(default_factory=datetime.now, description="评估时间")


class CapabilityEvaluator:
    """能力评估器"""
    
    def __init__(self):
        """初始化能力评估器"""
        self._evaluation_history: List[CapabilityEvaluationResult] = []
    
    def evaluate(
        self,
        capability: CapabilityDefinition,
        execution_result: Dict[str, Any],
        execution_time: float,
        error: Optional[str] = None
    ) -> CapabilityEvaluationResult:
        """
        评估能力执行质量
        
        Args:
            capability: 能力定义
            execution_result: 执行结果
            execution_time: 执行时间
            error: 错误信息（如果有）
            
        Returns:
            评估结果
        """
        capability_id = capability.metadata.capability_id
        
        # 1. 检查是否成功
        success = execution_result.get("success", False) and error is None
        
        # 2. 根据质量标准评估质量
        quality_score = 0.0
        quality_details = {}
        
        if success:
            # 根据质量标准计算质量分数
            quality_standards = capability.quality_standards.standards
            
            # 简单的质量评估逻辑（可以根据需要扩展）
            if quality_standards:
                # 检查执行结果是否满足质量标准
                standards_met = 0
                for standard in quality_standards:
                    # 这里可以根据标准内容进行更详细的检查
                    # 目前简化处理，假设如果执行成功且没有错误，就满足标准
                    if "必须基于实际" in standard or "不能假设" in standard:
                        # 检查执行结果是否包含实际数据
                        if execution_result.get("result") is not None:
                            standards_met += 1
                    else:
                        # 其他标准默认满足（如果执行成功）
                        standards_met += 1
                
                quality_score = standards_met / len(quality_standards) if quality_standards else 1.0
            else:
                quality_score = 1.0 if success else 0.0
            
            quality_details = {
                "standards_met": len(quality_standards) if quality_standards else 0,
                "total_standards": len(quality_standards) if quality_standards else 0,
                "execution_result_type": type(execution_result.get("result")).__name__
            }
        else:
            quality_score = 0.0
            quality_details = {
                "error": error or "执行失败",
                "execution_result": execution_result
            }
        
        # 3. 生成评估结果
        evaluation_result = CapabilityEvaluationResult(
            capability_id=capability_id,
            execution_time=execution_time,
            success=success,
            quality_score=quality_score,
            quality_details=quality_details,
            error=error
        )
        
        # 4. 保存到历史记录
        self._evaluation_history.append(evaluation_result)
        
        logger.info(
            "capability.evaluator.evaluate.completed",
            message="能力评估完成",
            capability_id=capability_id,
            success=success,
            quality_score=quality_score
        )
        
        return evaluation_result
    
    def get_quality_score(self, capability_id: str) -> float:
        """
        获取能力的平均质量分数
        
        Args:
            capability_id: 能力ID
            
        Returns:
            平均质量分数（0-1），如果没有评估记录则返回0.0
        """
        evaluations = [e for e in self._evaluation_history if e.capability_id == capability_id]
        
        if not evaluations:
            return 0.0
        
        total_score = sum(e.quality_score for e in evaluations)
        return total_score / len(evaluations)
    
    def get_success_rate(self, capability_id: str) -> float:
        """
        获取能力的成功率
        
        Args:
            capability_id: 能力ID
            
        Returns:
            成功率（0-1），如果没有评估记录则返回0.0
        """
        evaluations = [e for e in self._evaluation_history if e.capability_id == capability_id]
        
        if not evaluations:
            return 0.0
        
        success_count = sum(1 for e in evaluations if e.success)
        return success_count / len(evaluations)
    
    def get_performance_metrics(self, capability_id: str) -> Dict[str, Any]:
        """
        获取能力的性能指标
        
        Args:
            capability_id: 能力ID
            
        Returns:
            性能指标字典
        """
        evaluations = [e for e in self._evaluation_history if e.capability_id == capability_id]
        
        if not evaluations:
            return {
                "capability_id": capability_id,
                "total_executions": 0,
                "average_execution_time": 0.0,
                "average_quality_score": 0.0,
                "success_rate": 0.0
            }
        
        total_executions = len(evaluations)
        average_execution_time = sum(e.execution_time for e in evaluations) / total_executions
        average_quality_score = self.get_quality_score(capability_id)
        success_rate = self.get_success_rate(capability_id)
        
        return {
            "capability_id": capability_id,
            "total_executions": total_executions,
            "average_execution_time": average_execution_time,
            "average_quality_score": average_quality_score,
            "success_rate": success_rate,
            "recent_evaluations": [
                {
                    "timestamp": e.timestamp.isoformat(),
                    "success": e.success,
                    "quality_score": e.quality_score,
                    "execution_time": e.execution_time
                }
                for e in evaluations[-10:]  # 最近10次评估
            ]
        }
    
    def provide_optimization_suggestions(self, capability_id: str) -> List[str]:
        """
        提供优化建议
        
        Args:
            capability_id: 能力ID
            
        Returns:
            优化建议列表
        """
        evaluations = [e for e in self._evaluation_history if e.capability_id == capability_id]
        
        if not evaluations:
            return ["暂无评估数据，无法提供优化建议"]
        
        suggestions = []
        
        # 检查成功率
        success_rate = self.get_success_rate(capability_id)
        if success_rate < 0.8:
            suggestions.append(f"成功率较低（{success_rate:.1%}），建议检查能力实现逻辑")
        
        # 检查平均执行时间
        avg_time = sum(e.execution_time for e in evaluations) / len(evaluations)
        if avg_time > 5.0:
            suggestions.append(f"平均执行时间较长（{avg_time:.2f}秒），建议优化性能")
        
        # 检查质量分数
        quality_score = self.get_quality_score(capability_id)
        if quality_score < 0.7:
            suggestions.append(f"质量分数较低（{quality_score:.2f}），建议检查质量标准")
        
        # 检查最近的错误
        recent_errors = [e for e in evaluations[-10:] if not e.success]
        if recent_errors:
            error_types = {}
            for e in recent_errors:
                error_msg = e.error or "未知错误"
                error_type = error_msg.split(":")[0] if ":" in error_msg else error_msg
                error_types[error_type] = error_types.get(error_type, 0) + 1
            
            most_common_error = max(error_types.items(), key=lambda x: x[1])[0]
            suggestions.append(f"最近出现错误：{most_common_error}，建议检查并修复")
        
        if not suggestions:
            suggestions.append("能力执行良好，无需优化")
        
        return suggestions
    
    def get_evaluation_history(self, capability_id: Optional[str] = None) -> List[CapabilityEvaluationResult]:
        """
        获取评估历史
        
        Args:
            capability_id: 能力ID（可选，如果不提供则返回所有评估记录）
            
        Returns:
            评估结果列表
        """
        if capability_id:
            return [e for e in self._evaluation_history if e.capability_id == capability_id]
        else:
            return self._evaluation_history.copy()

