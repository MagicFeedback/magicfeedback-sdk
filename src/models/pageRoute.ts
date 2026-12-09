export enum TransitionType {
    PAGE = "PAGE",
    FINISH = "FINISH",
    REDIRECT = "REDIRECT",
    NEXT = 'NEXT',
    ALLOW = 'ALLOW',
}

export enum ConditionType {
    LOGICAL = 'LOGICAL',
    DIRECT = 'DIRECT',
    PRECONDITIONAL = 'PRECONDITIONAL',
    // DD-1094: shows (ALLOW) or skips (NEXT) one question of the page, the
    // one in `targetQuestionRef`, like PRECONDITIONAL does for the whole page.
    QUESTION = 'QUESTION',
}

export enum OperatorType {
    EQUAL = "EQUAL",
    NOEQUAL = "NOEQUAL",
    GREATER = "GREATER",
    LESS = "LESS",
    GREATEREQUAL = "GREATEREQUAL",
    LESSEQUAL = "LESSEQUAL",
    INQ = "INQ",
    NINQ = "NINQ",
    DEFAULT = "DEFAULT",
}

export enum StatusType {
    ACTIVE = "ACTIVE",
    DEPRECATED = "DEPRECATED",
    DELETE = "DELETE",
}

export class PageRoute {
    id: string;
    questionRef: string;
    typeCondition: ConditionType | string;
    typeOperator: OperatorType | string;
    value: string[] | any; // Adjust type based on typeCondition
    transition: TransitionType | string;
    transitionDestiny: string | null;
    status: StatusType | string;
    generatedAt?: Date | string;
    updatedAt?: Date | string;
    integrationPageId: string;
    position: number;
    option: string[];
    /** QUESTION rules: the ref of the question of this page they show or hide. */
    targetQuestionRef?: string | null;

    constructor(
        id: string,
        questionRef: string,
        typeOperator: OperatorType,
        value: string[] | any,
        transition: TransitionType,
        transitionDestiny: string,
        integrationPageId: string,
        typeCondition?: ConditionType,
        position?: number,
        option?: string[],
    ) {
        this.id = id;
        this.questionRef = questionRef;
        this.typeCondition = typeCondition || ConditionType.LOGICAL;
        this.typeOperator = typeOperator;
        this.value = value || [];
        this.transition = transition;
        this.transitionDestiny = transitionDestiny;
        this.status = StatusType.ACTIVE;
        this.generatedAt = new Date();
        this.updatedAt = new Date();
        this.integrationPageId = integrationPageId;
        this.position = position || 0;
        this.option = option || [];
    }
}