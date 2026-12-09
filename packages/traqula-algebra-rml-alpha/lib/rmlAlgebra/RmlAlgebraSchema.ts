import * as RmlAlgebra from './RmlAlgebra';

/**
 * Get the attributes of a relation, and check that each operator is defined on those of its operands (Definitions 10
 * to 13); a constant relation or a source operator can have none.
 * The attributes are to a relation what the variables in scope are to a SPARQL operation.
 * A tuple has a value for each of them, be it ϵ, so the certain and the possible ones (cVars and pVars) are the same
 * here. They differ again after lowering, where ϵ is an unbound variable.
 * @param operation The relation.
 * @return The attributes of the relation.
 * @throws Error if an operator is not defined on its operands.
 */
export function getRmlSchema(operation: RmlAlgebra.Operation): Set<RmlAlgebra.Attribute> {
  switch (operation.type) {
    case RmlAlgebra.Types.RELATION: {
      const schema = new Set(operation.attributes);
      const isTupleOfSchema = (tuple: object): boolean => {
        const attributes = Object.keys(tuple);
        return attributes.length === schema.size && attributes.every(attribute => schema.has(attribute));
      };
      if (schema.size !== operation.attributes.length || !operation.tuples.every(isTupleOfSchema)) {
        throw new Error('The tuples of a constant relation must have a term for each of its attributes, once');
      }
      return schema;
    }
    case RmlAlgebra.Types.SOURCE: {
      const schema = new Set(Object.keys(operation.queries));
      if (operation.recordAttribute !== undefined && schema.has(operation.recordAttribute)) {
        throw new Error(`A source operator can not give attribute '${operation.recordAttribute}' twice`);
      }
      return operation.recordAttribute === undefined ? schema : schema.add(operation.recordAttribute);
    }
    case RmlAlgebra.Types.EXTEND: {
      const schema = getRmlSchema(operation.input);
      if (schema.has(operation.attribute)) {
        throw new Error(`An extend operator can not give attribute '${operation.attribute}', which its input has`);
      }
      return schema.add(operation.attribute);
    }
    case RmlAlgebra.Types.PROJECT: {
      const schema = getRmlSchema(operation.input);
      if (operation.attributes.length === 0) {
        throw new Error('A project operator must keep at least one attribute');
      }
      for (const attribute of operation.attributes) {
        if (!schema.has(attribute)) {
          throw new Error(`A project operator can not keep attribute '${attribute}', which its input does not have`);
        }
      }
      return new Set(operation.attributes);
    }
    case RmlAlgebra.Types.EQJOIN: {
      const [ left, right ] = operation.input.map(getRmlSchema);
      for (const attribute of left) {
        if (right.has(attribute)) {
          throw new Error(`The operands of an equijoin both have attribute '${attribute}'`);
        }
      }
      for (const [ leftAttribute, rightAttribute ] of operation.conditions) {
        if (!left.has(leftAttribute) || !right.has(rightAttribute)) {
          throw new Error(`An equijoin can not join on '${leftAttribute}' and '${rightAttribute}', ` +
            'which are not attributes of its left and right operand');
        }
      }
      return new Set([ ...left, ...right ]);
    }
    case RmlAlgebra.Types.UNION: {
      const [ schema, ...others ] = operation.input.map(getRmlSchema);
      if (!schema) {
        throw new Error('A union needs at least one operand');
      }
      for (const other of others) {
        if (other.size !== schema.size || [ ...other ].some(attribute => !schema.has(attribute))) {
          throw new Error('The operands of a union must have the same attributes');
        }
      }
      return schema;
    }
  }
}
