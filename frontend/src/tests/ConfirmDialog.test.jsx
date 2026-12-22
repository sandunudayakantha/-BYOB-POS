import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useConfirmAction } from '../atomic/obj.confirm-dialog';

function DemoHarness({ onConfirm }) {
  const { confirm, confirmDialog } = useConfirmAction();
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          confirm({
            title: 'Delete Item?',
            message: 'Are you sure?',
            confirmLabel: 'Delete',
            loadingLabel: 'Deleting...',
            successMessage: 'Item removed.',
            errorMessage: 'Failed to remove.',
            variant: 'danger',
            onConfirm,
          })
        }
      >
        Trigger
      </button>
      {confirmDialog}
    </div>
  );
}

describe('ConfirmDialog / useConfirmAction', () => {
  it('transitions confirm -> loading -> inline success -> closed on Done', async () => {
    let resolveOp;
    const onConfirm = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveOp = resolve;
        }),
    );

    render(<DemoHarness onConfirm={onConfirm} />);

    fireEvent.click(screen.getByText('Trigger'));
    expect(screen.getByText('Delete Item?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Deleting...')).toBeInTheDocument();

    resolveOp();
    await waitFor(() => {
      expect(screen.getByText('Item removed.')).toBeInTheDocument();
    });
    expect(screen.getByText('Success')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByText('Item removed.')).not.toBeInTheDocument();
    });
  });

  it('transitions to inline error on rejection and allows retry', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(undefined);

    render(<DemoHarness onConfirm={onConfirm} />);

    fireEvent.click(screen.getByText('Trigger'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(screen.getByText('Action Failed')).toBeInTheDocument();
    });
    expect(screen.getByText('Network down')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Item removed.')).toBeInTheDocument();
    });
  });
});
