/** The red star after a label. Decorative: the field itself carries `required`. */
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-error">
      {" "}
      *
    </span>
  );
}
