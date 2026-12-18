export type FormFieldType =
	| 'text'
	| 'bool'
	| 'obs'
	| 'value'
	| 'number'
	| 'email'
	| 'phone'
	| 'supplier'
	| 'client'
	| 'company'
	| 'date'
	| 'building'
	| 'cnpj'
	| 'transactionType'
	| 'incomeTransactionType'
	| 'expenseTransactionType';

export type FormFieldValue = string | object;

export type FormFieldDefinition = {
	name: string;
	type: FormFieldType;
	label?: string;
	size?: number;
	minwidth?: number;
	required?: boolean;
	value?: FormFieldValue;
	postKey?: string;
	allowCreate?: boolean; // supplier and client lists: offer to register what was typed
	onChange?: (value: any) => void;
};
