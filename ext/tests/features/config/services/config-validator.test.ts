/**
 * 配置验证器单元测试
 */

import { ConfigValidator, ConfigItemDefinition } from '../../../../src/features/config/services/config-validator';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('ConfigValidator', () => {
  let validator: ConfigValidator;
  let mockContext: ModuleContext;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: vscode,
    };

    injector.setContext(mockContext);
    validator = new ConfigValidator(mockContext);
  });

  describe('registerDefinition', () => {
    it('应该能够注册配置项定义', () => {
      const definition: ConfigItemDefinition = {
        key: 'test.key',
        type: 'string',
        default: 'default-value',
      };

      validator.registerDefinition(definition);

      const config = { 'test.key': 'value' };
      const result = validator.validate(config);

      expect(result.valid).toBe(true);
    });
  });

  describe('registerDefinitions', () => {
    it('应该能够注册多个配置项定义', () => {
      const definitions: ConfigItemDefinition[] = [
        { key: 'key1', type: 'string' },
        { key: 'key2', type: 'number' },
        { key: 'key3', type: 'boolean' },
      ];

      validator.registerDefinitions(definitions);

      const config = {
        key1: 'value1',
        key2: 42,
        key3: true,
      };

      const result = validator.validate(config);
      expect(result.valid).toBe(true);
    });
  });

  describe('validate', () => {
    it('应该验证有效的配置', () => {
      const config = {
        'aicoding.localService.url': 'http://localhost:3001',
        'aicoding.localService.timeout': 30000,
      };

      const result = validator.validate(config);
      expect(result.valid).toBe(true);
    });

    it('应该拒绝缺少必需字段的配置', () => {
      validator.registerDefinition({
        key: 'required.key',
        type: 'string',
        required: true,
      });

      const config = {};

      const result = validator.validate(config);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.key === 'required.key')).toBe(true);
    });

    it('应该使用默认值', () => {
      validator.registerDefinition({
        key: 'default.key',
        type: 'string',
        default: 'default-value',
      });

      const config: any = {};

      const result = validator.validate(config);
      expect(result.valid).toBe(true);
      expect(config['default.key']).toBe('default-value');
    });

    it('应该验证类型', () => {
      validator.registerDefinition({
        key: 'type.key',
        type: 'number',
      });

      const config = {
        'type.key': 'not-a-number',
      };

      const result = validator.validate(config);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该验证自定义验证器', () => {
      validator.registerDefinition({
        key: 'custom.key',
        type: 'number',
        validator: (value) => value > 0 && value < 100,
        errorMessage: '值必须在 0-100 之间',
      });

      const config1 = { 'custom.key': 50 };
      const result1 = validator.validate(config1);
      expect(result1.valid).toBe(true);

      const config2 = { 'custom.key': 200 };
      const result2 = validator.validate(config2);
      expect(result2.valid).toBe(false);
    });

    it('应该警告未知的配置项', () => {
      const config = {
        'unknown.key': 'value',
      };

      const result = validator.validate(config);
      expect(result.valid).toBe(true);
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.some(w => w.key === 'unknown.key')).toBe(true);
    });
  });

  describe('migrateConfig', () => {
    it('应该能够迁移配置', () => {
      const oldConfig = {
        'old.key': 'value',
      };

      const newConfig = validator.migrateConfig(oldConfig, '1.0.0', '2.0.0');

      expect(newConfig).toBeDefined();
      expect(newConfig['old.key']).toBe('value');
    });
  });
});

