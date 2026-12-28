import React, { useState } from 'react';
import { Button, Input, Modal, Space } from 'antd';

import type { CustomModalProps } from '../src';
import { useModal, useGlobalModal } from '../src';

interface ConfirmModalProps extends CustomModalProps<{ value: string }> {
  placeholder?: string;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  customClose,
  customOk,
  afterClose,
  placeholder,
  ...props
}) => {
  const [value, setValue] = useState('');

  return (
    <Modal
      open={open}
      title="Basic useModal Demo"
      onCancel={customClose}
      afterClose={afterClose}
      onOk={() => customOk?.({ value })}
      {...props}
    >
      <Input
        placeholder={placeholder ?? 'input something'}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </Modal>
  );
};

export const BasicModalDemo: React.FC = () => {
  const [result, setResult] = useState<string | null>(null);

  const [openModal, holder] = useModal(ConfirmModal, {
    title: 'Title',
    placeholder: 'This placeholder comes from defaultProps',
    customOk: ({ value }) => {
      setResult(value);
    },
  });

  const openGlobalModal = useGlobalModal(ConfirmModal, (placeholder: string) => ({
    title: 'Global Title',
    placeholder,
    customOk: ({ value }) => {
      setResult(value);
    },
  }));

  return (
    <Space>
      <Button onClick={() => openModal()}>Open Local Modal</Button>
      <Button onClick={() => openGlobalModal('This placeholder comes from open()')}>
        Open Global Modal
      </Button>
      {holder}
      {result && <div style={{ marginTop: 8 }}>Result: {result}</div>}
    </Space>
  );
};

export default BasicModalDemo;
