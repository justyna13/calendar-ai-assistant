type TApiHealthResponse = {
    message: string;
}

export const getHealth = async (): Promise<TApiHealthResponse> => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/health`);

    if (!response.ok) {
        throw Error('Api health check failed');
    }

    return response.json();
}

type TSessionStatus = {
    authenticated: boolean;
    email: string | null;
}

export const getSessionStatus = async (): Promise<TSessionStatus> => {
    const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/auth/session`,
        {
            credentials: "include",
            cache: "no-store"
        },
    );

    if (!response.ok) {
        throw Error("Session status check failed");
    }

    return response.json();
}

export const logout = async (): Promise<void> => {
    const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/auth/logout`,
        {
            method: "POST",
            credentials: "include"
        },
    );

    if (!response.ok) {
        throw Error("Logout failed");
    }
}

export type TCalendarEvent = {
    id: string;
    summary?: string;
    start: {
        dateTime?: string;
        date?: string;
    };
    end: {
        dateTime?: string;
        date?: string;
    };
};

export const getCalendarEvents = async (
    timeMin: string,
    timeMax: string,
): Promise<TCalendarEvent[]> => {
    const query = new URLSearchParams({
        time_min: timeMin,
        time_max: timeMax,
    });

    const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/calendar/events?${query}`,
        {
            credentials: "include",
            cache: "no-store",
        },
    );

    if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as {
            detail?: string;
        } | null;

        throw Error(errorBody?.detail ?? "Calendar events request failed");
    }

    return response.json();
}

export type TChatReply = {
    reply: string;
    pending_event: {
        id: number;
        title: string;
        start_at: string;
        end_at: string;
        status: string;
    } | null;
};

export const chatWithCalendar = async (message: string): Promise<TChatReply> => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/chat`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ message })
    });

    if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as {
            detail?: string;
        } | null;

        throw Error(errorBody?.detail ?? "Chat request failed");
    }

    return response.json();
};

export type TConfirmPendingEventResult = {
    status: string;
    google_event_id: string;
}

export const confirmPendingEvent = async (
    draftId: number
): Promise<TConfirmPendingEventResult> => {
    const reponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/pending_events/${draftId}/confirm`,
        {
            method: "POST",
            credentials: "include"
        }
    );

    if (!reponse.ok) {
        const errorBody = (await reponse.json().catch(() => null)) as {
            detail?: string;
        } | null;

        throw Error(errorBody?.detail ?? "Could not add the event to Google Calendar");
    }

    return reponse.json();
}