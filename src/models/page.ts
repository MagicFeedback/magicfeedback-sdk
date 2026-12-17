import {NativeQuestion} from "./types";
import {PageRoute} from "./pageRoute";

export class Page {
    id: string;
    position: number;
    generatedAt: string;
    updatedAt: string;
    status: string;
    integrationId: string;
    integrationQuestions: NativeQuestion[];
    integrationPageRoutes?: PageRoute[];
    /** DD-1110: shuffles with the flagged pages next to it, once per response. */
    shuffleWithNearby?: boolean;

    constructor(
        id: string,
        position: number,
        integrationId: string,
        integrationQuestions: NativeQuestion[],
        integrationPageRoutes: PageRoute[],
    ) {
        this.id = id;
        this.position = position;
        this.generatedAt = new Date().toISOString();
        this.updatedAt = new Date().toISOString();
        this.status = 'ACTIVE';
        this.integrationId = integrationId;
        this.integrationQuestions = integrationQuestions;
        this.integrationPageRoutes = integrationPageRoutes;
    }
}