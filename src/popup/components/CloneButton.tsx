interface CloneButtonProps {
  count: number;
  onClick: () => void;
  disabled: boolean;
}

export function CloneButton({ count, onClick, disabled }: CloneButtonProps) {
  return (
    <button
      className="clone-button"
      onClick={onClick}
      disabled={disabled || count === 0}
    >
      Clone {count} Issue{count !== 1 ? 's' : ''}
    </button>
  );
}
