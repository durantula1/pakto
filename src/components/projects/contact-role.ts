/** A client contact's role on a project: one decides on offers and changes, the rest only follow. */
export function contactRoleLabel(isPrimary: boolean, legal = false) {
  if (legal) return isPrimary ? "Основен контакт" : "Допълнителен контакт";
  return isPrimary ? "Одобряващ" : "Наблюдател";
}

export function contactRoleHint(isPrimary: boolean, legal = false) {
  if (legal)
    return isPrimary
      ? "Потвърждава хонорара и получава имейлите по делото."
      : "Вижда делото, без да потвърждава хонорара.";
  return isPrimary ? "Одобрява, иска промяна или отказва оферти и промени." : "Вижда офертите и промените, без да решава по тях.";
}
