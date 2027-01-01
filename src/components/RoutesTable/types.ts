import type { RouteItemProps } from "incyclist-services";

export interface RoutesTableProps {
    routes: Array<RouteItemProps>;
    /** called once all rows are rendered and listen to the updates of their route */
    onRendered?: () => void;
}

