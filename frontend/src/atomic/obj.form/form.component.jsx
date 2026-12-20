import React, { createContext, useContext, useRef } from 'react';

const FormContext = createContext(null);

export function Form({
  children,
  onSubmit,
  className = 'space-y-4',
  ...props
}) {
  const fieldGetters = useRef(new Map());

  const registerField = (name, getValue) => {
    fieldGetters.current.set(name, getValue);
  };

  const unregisterField = (name) => {
    fieldGetters.current.delete(name);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const values = {};
    for (const [name, getter] of fieldGetters.current.entries()) {
      values[name] = getter();
    }
    if (onSubmit) {
      onSubmit(values);
    }
  };

  return (
    <FormContext.Provider value={{ registerField, unregisterField }}>
      <form onSubmit={handleSubmit} className={className} {...props}>
        {children}
      </form>
    </FormContext.Provider>
  );
}

export function FormFields({ children, className = 'space-y-4' }) {
  return <div className={className}>{children}</div>;
}

export function FormField({
  name,
  label,
  defaultValue = '',
  type = 'text',
  required = false,
  placeholder = '',
  className = '',
  error = null,
}) {
  const ctx = useContext(FormContext);
  const inputRef = useRef(null);

  React.useEffect(() => {
    if (!ctx) return;
    ctx.registerField(name, () => inputRef.current?.value ?? '');
    return () => ctx.unregisterField(name);
  }, [ctx, name]);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={name} className="text-sm font-semibold text-ink-secondary">
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}
      <input
        ref={inputRef}
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        className={`w-full px-3.5 py-2.5 rounded-lg border bg-surface text-ink placeholder-ink-muted/70 text-sm focus:outline-none focus:ring-2 transition ${
          error
            ? 'border-danger focus:ring-danger/25'
            : 'border-theme focus:ring-primary/25 focus:border-primary'
        }`}
      />
      {error && <p className="text-xs text-danger mt-0.5">{error}</p>}
    </div>
  );
}

Form.Fields = FormFields;
Form.Field = FormField;
