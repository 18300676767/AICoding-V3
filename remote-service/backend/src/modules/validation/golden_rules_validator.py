"""
上帝规则验证器
检测AI回复是否违反上帝规则，并在检测到违反时进行过滤或警告
"""

import re
from typing import Any, Dict, List, Optional, Tuple

from backend.src.logger import get_logger

logger = get_logger(__name__)


class GoldenRulesValidator:
    """上帝规则验证器"""
    
    # 禁止词汇列表（GR001 - 禁止假设）
    FORBIDDEN_WORDS = [
        "假设", "可能", "推测", "应该", "可以进一步推测",
        "如果代码是这样的", "假设代码包含", "可能位于某个文件",
        "假设文件路径为", "假设的原始代码", "示例代码（假设）"
    ]
    
    # 工具调用JSON格式模式（GR001, GR006 - 禁止在文本中输出工具调用JSON）
    TOOL_CALL_JSON_PATTERNS = [
        r'\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"arguments"\s*:\s*\{[^}]*\}\s*\}',
        r'\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"arguments"\s*:\s*"[^"]*"\s*\}',
        r'\{\s*"tool"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[^}]*\}\s*\}',
        r'```json\s*\{\s*"name"\s*:\s*"[^"]+"',
    ]
    
    # 假设性表述模式
    ASSUMPTION_PATTERNS = [
        r'假设\w+',
        r'可能\w+',
        r'推测\w+',
        r'应该\w+',
        r'如果\w+是这样的',
        r'假设\w+路径为',
    ]
    
    # 工具调用说明模式（GR006 - 禁止说明但不调用）
    TOOL_CALL_DESCRIPTION_PATTERNS = [
        r'我将调用\w+',
        r'我们可以使用\w+',
        r'请稍等，我即将执行',
        r'现在我们先调用\w+',
        r'我将使用\w+工具',
    ]
    
    def __init__(self):
        """初始化验证器"""
        # 编译正则表达式以提高性能
        self._tool_call_json_regex = [
            re.compile(pattern, re.IGNORECASE | re.MULTILINE) 
            for pattern in self.TOOL_CALL_JSON_PATTERNS
        ]
        self._assumption_regex = [
            re.compile(pattern, re.IGNORECASE) 
            for pattern in self.ASSUMPTION_PATTERNS
        ]
        self._tool_call_desc_regex = [
            re.compile(pattern, re.IGNORECASE) 
            for pattern in self.TOOL_CALL_DESCRIPTION_PATTERNS
        ]
    
    def validate(self, content: str, tool_calls: Optional[List[Dict[str, Any]]] = None) -> Tuple[bool, List[Dict[str, Any]]]:
        """
        验证AI回复内容是否违反上帝规则
        
        Args:
            content: AI回复内容
            tool_calls: 实际调用的工具列表（用于判断是否真的调用了工具）
            
        Returns:
            (是否通过验证, 违反规则列表)
        """
        violations = []
        
        # 检查GR001 - 禁止假设
        assumption_violations = self._check_assumptions(content)
        if assumption_violations:
            violations.extend(assumption_violations)
        
        # 检查GR001, GR006 - 禁止在文本中输出工具调用JSON格式
        json_violations = self._check_tool_call_json(content, tool_calls)
        if json_violations:
            violations.extend(json_violations)
        
        # 检查GR006 - 禁止说明工具调用但不实际调用
        description_violations = self._check_tool_call_descriptions(content, tool_calls)
        if description_violations:
            violations.extend(description_violations)
        
        is_valid = len(violations) == 0
        
        if not is_valid:
            logger.warning(
                "golden_rules.validation.failed",
                message="AI回复违反上帝规则",
                violation_count=len(violations),
                violations=[v.get("rule_id") for v in violations],
                content_preview=content[:200]
            )
        
        return is_valid, violations
    
    def _check_assumptions(self, content: str) -> List[Dict[str, Any]]:
        """检查是否包含假设性表述（GR001）"""
        violations = []
        
        # 检查禁止词汇
        for word in self.FORBIDDEN_WORDS:
            if word in content:
                violations.append({
                    "rule_id": "GR001",
                    "title": "禁止假设",
                    "violation_type": "forbidden_word",
                    "violation_content": word,
                    "severity": "high",
                    "message": f"检测到禁止词汇: {word}"
                })
        
        # 检查假设性表述模式
        for pattern in self._assumption_regex:
            matches = pattern.findall(content)
            if matches:
                for match in matches[:3]:  # 限制数量
                    violations.append({
                        "rule_id": "GR001",
                        "title": "禁止假设",
                        "violation_type": "assumption_pattern",
                        "violation_content": match,
                        "severity": "high",
                        "message": f"检测到假设性表述: {match}"
                    })
        
        return violations
    
    def _check_tool_call_json(self, content: str, tool_calls: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        """检查是否在文本中输出了工具调用的JSON格式（GR001, GR006）"""
        violations = []
        
        # 检查工具调用JSON格式
        for pattern in self._tool_call_json_regex:
            matches = pattern.findall(content)
            if matches:
                for match in matches[:3]:  # 限制数量
                    # 如果实际调用了工具，这可能是说明性的，但仍然违反规则
                    # 因为规则明确禁止在文本中输出JSON格式
                    violations.append({
                        "rule_id": "GR001/GR006",
                        "title": "禁止在文本中输出工具调用JSON格式",
                        "violation_type": "tool_call_json_in_text",
                        "violation_content": match[:100],  # 限制长度
                        "severity": "critical",
                        "message": "检测到在文本中输出了工具调用的JSON格式，这是明确禁止的。工具调用必须通过Function Calling API执行，不能在文本中输出JSON格式。"
                    })
        
        return violations
    
    def _check_tool_call_descriptions(self, content: str, tool_calls: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        """检查是否说明了工具调用但没有实际调用（GR006）"""
        violations = []
        
        # 检查工具调用说明模式
        has_description = False
        for pattern in self._tool_call_desc_regex:
            if pattern.search(content):
                has_description = True
                break
        
        # 如果说明了工具调用，但没有实际调用工具，则违反规则
        if has_description and (not tool_calls or len(tool_calls) == 0):
            violations.append({
                "rule_id": "GR006",
                "title": "工具优先",
                "violation_type": "tool_call_description_without_execution",
                "violation_content": "说明了工具调用但没有实际调用",
                "severity": "high",
                "message": "检测到说明了工具调用（如'我将调用工具'、'我们可以使用工具'），但没有通过Function Calling API实际调用工具。必须直接调用工具，而不是在文本中说明。"
            })
        
        return violations
    
    def filter_violations(self, content: str, violations: List[Dict[str, Any]]) -> str:
        """
        过滤违反规则的内容
        
        Args:
            content: 原始内容
            violations: 违反规则列表
            
        Returns:
            过滤后的内容
        """
        filtered_content = content
        
        # 过滤工具调用JSON格式
        for violation in violations:
            if violation.get("violation_type") == "tool_call_json_in_text":
                violation_content = violation.get("violation_content", "")
                if violation_content:
                    # 移除JSON代码块
                    filtered_content = re.sub(
                        r'```json\s*' + re.escape(violation_content[:50]) + r'[^`]*```',
                        '[工具调用JSON格式已移除 - 工具调用应通过Function Calling API执行]',
                        filtered_content,
                        flags=re.IGNORECASE | re.MULTILINE
                    )
                    # 移除内联JSON
                    filtered_content = re.sub(
                        re.escape(violation_content[:50]) + r'[^}]*\}',
                        '[工具调用JSON格式已移除]',
                        filtered_content,
                        flags=re.IGNORECASE
                    )
        
        return filtered_content
    
    def generate_warning_message(self, violations: List[Dict[str, Any]]) -> str:
        """
        生成警告消息
        
        Args:
            violations: 违反规则列表
            
        Returns:
            警告消息
        """
        if not violations:
            return ""
        
        critical_violations = [v for v in violations if v.get("severity") == "critical"]
        high_violations = [v for v in violations if v.get("severity") == "high"]
        
        warning_parts = []
        
        if critical_violations:
            warning_parts.append("⚠️ **严重违反上帝规则**：")
            for v in critical_violations[:3]:  # 限制数量
                warning_parts.append(f"- {v.get('message', '')}")
        
        if high_violations:
            warning_parts.append("\n⚠️ **违反上帝规则**：")
            for v in high_violations[:3]:  # 限制数量
                warning_parts.append(f"- {v.get('message', '')}")
        
        return "\n".join(warning_parts)


# 全局验证器实例
_validator: Optional[GoldenRulesValidator] = None


def get_golden_rules_validator() -> GoldenRulesValidator:
    """获取上帝规则验证器实例（单例）"""
    global _validator
    if _validator is None:
        _validator = GoldenRulesValidator()
    return _validator

