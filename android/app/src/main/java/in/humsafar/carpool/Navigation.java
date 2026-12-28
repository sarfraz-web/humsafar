package in.humsafar.carpool;

import java.net.URI;

final class Navigation {
    enum Target { APP, EXTERNAL, BLOCK }
    static Target target(String origin, String destination) {
        try {
            URI site = URI.create(origin), next = URI.create(destination);
            if (next.getUserInfo() != null || next.getHost() == null) return Target.BLOCK;
            if (site.getScheme().equals(next.getScheme()) && site.getHost().equals(next.getHost())
                    && site.getPort() == next.getPort()) return Target.APP;
            return "https".equals(next.getScheme()) ? Target.EXTERNAL : Target.BLOCK;
        } catch (IllegalArgumentException badUrl) {
            return Target.BLOCK;
        }
    }
}
