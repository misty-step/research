# Keep the system as small as its promises

## Promises

1. **Subtraction beats addition.** Before adding a new file, flag, abstraction, or helper, delete or simplify what already exists. A change that cuts net lines while keeping every promise outranks one that layers more code on top.
2. **One deep module beats five shallow wrappers.** Keep state, invariants, and callers close together behind small, obvious interfaces. Never invent pass-through layers, speculative extension points, or config switches with a single user.
3. **Every growth spurt justifies its weight.** When a subsystem grows faster than the promises it keeps, pause feature work, sketch the smallest structure that still honors `intent/`, and retire the excess.
4. **Plain code over clever machinery.** Use the standard library and direct control flow before adding a dependency, framework, or meta-programming layer. Someone reading a file cold should grasp what it does in one pass.
5. **Delete dead paths completely.** Retired features, superseded layouts, unused flags, and compatibility shims without live callers are removed in the same change — never left behind comments or fallback toggles.
