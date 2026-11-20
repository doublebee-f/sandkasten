// Copyright (c) 2026 - FluidNC
// Use of this source code is governed by a GPLv3 license that can be found in the LICENSE file.

#include "PlaylistParse.h"

#include <cstdio>
#include <cstdlib>  // strtol
#include <cstring>
#include <strings.h>  // strcasecmp

namespace PlaylistParse {

    bool has_ext_in(const std::string& name, const char* exts) {
        if (!exts || !*exts) {
            return true;
        }
        const char* p = exts;
        while (*p) {
            while (*p == ' ') {
                ++p;
            }
            const char* e  = p;
            while (*e && *e != ' ') {
                ++e;
            }
            size_t el = static_cast<size_t>(e - p);
            if (el && name.size() >= el && strncasecmp(name.c_str() + name.size() - el, p, el) == 0) {
                return true;
            }
            p = e;
        }
        return false;
    }

    bool parse_directive(const std::string& raw, Options& options) {
        size_t begin = raw.find_first_not_of(" \t\r");
        if (begin == std::string::npos || raw[begin] != '#') {
            return false;
        }
        std::string body = raw.substr(begin + 1);
        size_t      eq   = body.find('=');
        if (eq == std::string::npos) {
            return false;  // ordinary comment, e.g. "# Sandtisch-Playlist"
        }

        auto trim = [](const std::string& s) {
            size_t b = s.find_first_not_of(" \t\r");
            if (b == std::string::npos) {
                return std::string();
            }
            size_t e = s.find_last_not_of(" \t\r");
            return s.substr(b, e - b + 1);
        };
        std::string key   = trim(body.substr(0, eq));
        std::string value = trim(body.substr(eq + 1));

        int on_off = -1;
        auto flag  = [&](const std::string& v) {
            if (strcasecmp(v.c_str(), "on") == 0 || strcasecmp(v.c_str(), "true") == 0 ||
                strcasecmp(v.c_str(), "yes") == 0 || v == "1") {
                on_off = 1;
            } else if (strcasecmp(v.c_str(), "off") == 0 || strcasecmp(v.c_str(), "false") == 0 ||
                       strcasecmp(v.c_str(), "no") == 0 || v == "0") {
                on_off = 0;
            }
            return on_off >= 0;
        };

        if (strcasecmp(key.c_str(), "shuffle") == 0) {
            if (!flag(value)) {
                return false;
            }
            options.shuffle = on_off;
        } else if (strcasecmp(key.c_str(), "repeat") == 0) {
            if (!flag(value)) {
                return false;
            }
            options.mode = on_off;  // repeat=on -> loop, off -> single
        } else if (strcasecmp(key.c_str(), "mode") == 0) {
            if (strcasecmp(value.c_str(), "loop") == 0) {
                options.mode = 1;
            } else if (strcasecmp(value.c_str(), "single") == 0) {
                options.mode = 0;
            } else if (flag(value)) {
                options.mode = on_off;
            } else {
                return false;
            }
        } else if (strcasecmp(key.c_str(), "pause") == 0) {
            char* end = nullptr;
            long  sec = strtol(value.c_str(), &end, 10);
            if (end == value.c_str() || *end) {
                return false;  // not a plain number
            }
            if (sec < 0) {
                sec = 0;
            } else if (sec > 86400) {
                sec = 86400;  // matches $Playlist/PauseTime bounds
            }
            options.pause = static_cast<int>(sec);
        } else if (strcasecmp(key.c_str(), "pause_from_start") == 0) {
            if (!flag(value)) {
                return false;
            }
            options.pause_from_start = on_off;
        } else if (strcasecmp(key.c_str(), "clear") == 0) {
            if (!parse_clear_mode(value.c_str(), options.clear)) {
                return false;
            }
        } else {
            return false;
        }
        return true;
    }

    std::string clean_line(const std::string& raw) {
        size_t end     = raw.size();
        size_t comment = raw.find('#');
        if (comment != std::string::npos) {
            end = comment;
        }
        size_t b = raw.find_first_not_of(" \t\r");
        if (b == std::string::npos || b >= end) {
            return {};  // blank or comment-only
        }
        size_t      e = raw.find_last_not_of(" \t\r", end - 1);
        std::string out;
        if (raw[b] != '/') {
            out += '/';
        }
        out.append(raw, b, e - b + 1);
        return out;
    }

    std::vector<std::string> parse_playlist(const std::string& content, size_t max_items) {
        std::vector<std::string> items;
        size_t                   pos = 0;
        while (pos < content.size() && items.size() < max_items) {
            size_t      eol  = content.find('\n', pos);
            std::string path = clean_line(content.substr(pos, eol == std::string::npos ? std::string::npos : eol - pos));
            pos              = eol == std::string::npos ? content.size() : eol + 1;
            if (!path.empty()) {
                items.push_back(path);
            }
        }
        return items;
    }

    float first_rho(const std::string& content) {
        float coords[3][2];
        int   found = 0;
        size_t pos  = 0;
        while (found < 3 && pos < content.size()) {
            size_t      eol  = content.find('\n', pos);
            std::string line = content.substr(pos, eol == std::string::npos ? std::string::npos : eol - pos);
            pos              = eol == std::string::npos ? content.size() : eol + 1;

            if (line.empty() || line[0] == '#') {
                continue;
            }
            float t, r;
            if (sscanf(line.c_str(), "%f %f", &t, &r) == 2) {
                coords[found][0] = t;
                coords[found][1] = r;
                found++;
            }
        }
        if (found == 0) {
            return -1.0f;
        }
        auto isZero = [](float* c) { return c[0] > -1e-9f && c[0] < 1e-9f && c[1] > -1e-9f && c[1] < 1e-9f; };
        if (found >= 3 && isZero(coords[0]) && isZero(coords[1])) {
            return coords[2][1];
        }
        return coords[0][1];
    }

    Clear choose_clear(int clear_mode, float first_rho, uint32_t rnd) {
        const Clear randomized[3] = { Clear::FromIn, Clear::FromOut, Clear::Sideway };
        switch (clear_mode) {
            case CLEAR_IN:
                return Clear::FromIn;
            case CLEAR_OUT:
                return Clear::FromOut;
            case CLEAR_SIDEWAY:
                return Clear::Sideway;
            case CLEAR_RANDOM:
                return randomized[rnd % 3];
            case CLEAR_ADAPTIVE:
                if (first_rho < 0.0f) {
                    // Unknown start; pick one of the two radial clears at
                    // random.  Adaptive never uses the sideway clear -- it
                    // only chooses between clear-from-in and clear-from-out.
                    return (rnd & 1u) ? Clear::FromIn : Clear::FromOut;
                }
                return first_rho < 0.5f ? Clear::FromOut : Clear::FromIn;
            default:
                return Clear::None;
        }
    }

    bool parse_clear_mode(const char* name, int& mode) {
        if (!name || !*name) {
            return false;
        }
        struct {
            const char* key;
            int         value;
        } table[] = {
            { "none", CLEAR_NONE },     { "adaptive", CLEAR_ADAPTIVE }, { "in", CLEAR_IN },
            { "out", CLEAR_OUT },       { "sideway", CLEAR_SIDEWAY },   { "side", CLEAR_SIDEWAY },
            { "random", CLEAR_RANDOM },
        };
        for (auto const& e : table) {
            if (strcasecmp(name, e.key) == 0) {
                mode = e.value;
                return true;
            }
        }
        return false;
    }

    bool parse_run_args(const std::string& value, std::string& path, std::string& clear_mode) {
        path.clear();
        clear_mode.clear();

        size_t end = value.find_last_not_of(" \t\r");
        if (end == std::string::npos) {
            return false;
        }
        size_t begin = value.find_first_not_of(" \t\r");

        size_t last_ws = value.find_last_of(" \t", end);
        size_t tok     = last_ws == std::string::npos || last_ws < begin ? begin : last_ws + 1;
        if (value.compare(tok, 6, "clear=") == 0) {
            clear_mode = value.substr(tok + 6, end - (tok + 6) + 1);
            if (tok == begin) {
                return false;  // "clear=<mode>" with no path
            }
            end = value.find_last_not_of(" \t\r", last_ws);
        }
        path = value.substr(begin, end - begin + 1);
        return true;
    }
}
